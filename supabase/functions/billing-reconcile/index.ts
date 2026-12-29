// POST {} — the daily safety net behind the Stripe webhook (spec §15.3). Runs at 09:00 UTC by pg_cron
// (migration 20261228000000_plan_changes.sql), or any time by staff with the RECONCILE_TOKEN secret:
//   curl -X POST https://gbiribpgeolhwfsduluy.supabase.co/functions/v1/billing-reconcile -H "Authorization: Bearer $RECONCILE_TOKEN"
//
// 1. Re-reads from Stripe every live subscription in `subscriptions`, every pending `subscription_changes`, and every
//    Stripe customer in `billing_customers` (which catches a paid checkout whose webhook never arrived).
// 2. Saves any difference through the same saveSubscription() the webhook uses.
// 3. Marks pending changes whose effective date has passed as applied, and logs the downgrade_completed event.
// 4. Emails ALERT_EMAIL (default ADMIN_EMAIL) about Stripe events that couldn't be delivered in the last 24 h,
//    and about any call that failed.
// 5. Writes one billing_runs row. Members can't call it.

import { ADMIN_EMAIL, json, preflight, sendEmails, serviceClient, SITE_NAME } from "../_shared/common.ts";
import { findPlan } from "../_shared/catalog.ts";
import { HttpError, LIVE_STATUSES, saveSubscription, type StripeObject, stripe } from "../_shared/stripe.ts";
import { recordPlanEvent } from "../_shared/plans.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, 405, { error: "Use POST" });

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const expected = Deno.env.get("RECONCILE_TOKEN") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!expected && token !== serviceKey) return json(req, 503, { error: "RECONCILE_TOKEN isn't set." });
  if (token !== expected && token !== serviceKey) return json(req, 401, { error: "Not allowed." });

  const db = serviceClient();
  const errors: string[] = [];
  let checked = 0;
  let changed = 0;

  const fail = (what: string, err: unknown) => {
    const message = `${what}: ${err instanceof Error ? err.message : String(err)}`;
    errors.push(message);
    console.error(message);
  };

  try {
    // 1. Live subscriptions and pending changes (their subscription may already be past its live status).
    const { data: live } = await db.from("subscriptions").select("id, plan, status, current_period_end, cancel_at_period_end").in("status", LIVE_STATUSES);
    const { data: pending } = await db.from("subscription_changes").select("*").eq("status", "pending");
    const ids = [...new Set([...(live ?? []).map((s) => s.id as string), ...(pending ?? []).map((c) => c.subscription_id as string)])];
    const before = new Map((live ?? []).map((s) => [s.id as string, s]));
    const seen = new Set<string>();

    for (const id of ids) {
      try {
        const sub = await stripe("GET", `subscriptions/${id}`);
        checked++;
        seen.add(id);
        const planBefore = before.get(id)?.plan ?? null;
        await saveSubscription(sub);
        const planAfter = findPlan(sub.items?.data?.[0]?.price?.lookup_key)?.id ?? null;
        if (LIVE_STATUSES.includes(sub.status) && planBefore && planAfter && planBefore !== planAfter) {
          changed++;
          await recordPlanEvent({
            userId: sub.metadata?.gg_user_id as string,
            subscriptionId: id,
            event: "downgrade_completed",
            fromPlan: planBefore,
            toPlan: planAfter,
            source: "reconcile",
            effectiveAt: new Date().toISOString(),
          });
        } else if (planBefore !== planAfter) {
          changed++;
        }
      } catch (err) {
        // A deleted subscription makes Stripe answer 404: the webhook handles the delete, nothing to fix.
        const code = (err as { code?: string }).code;
        if (code !== "resource_missing") fail(`subscription ${id}`, err);
      }
    }

    // 2. Customers with no live row we've seen: a checkout whose events never arrived.
    const { data: customers } = await db.from("billing_customers").select("user_id, stripe_customer_id").limit(500);
    for (const c of customers ?? []) {
      if (seen.has(c.user_id as string)) continue;
      try {
        const list = await stripe("GET", "subscriptions", { customer: c.stripe_customer_id, status: "all", limit: 5 });
        for (const sub of (list.data ?? []) as StripeObject[]) {
          if (!LIVE_STATUSES.includes(sub.status) || seen.has(sub.id)) continue;
          checked++;
          seen.add(sub.id);
          changed++;
          await saveSubscription(await stripe("GET", `subscriptions/${sub.id}`));
          await recordPlanEvent({
            userId: c.user_id as string,
            subscriptionId: sub.id,
            event: "subscribed",
            toPlan: findPlan(sub.items?.data?.[0]?.price?.lookup_key)?.id ?? null,
            source: "reconcile",
            ref: `reconcile:${sub.id}`,
          });
        }
      } catch (err) {
        fail(`customer ${c.stripe_customer_id}`, err);
      }
    }

    // 3. Pending changes whose date has passed.
    for (const c of pending ?? []) {
      try {
        if (new Date(c.effective_at as string).getTime() > Date.now()) continue;
        const sub = await stripe("GET", `subscriptions/${c.subscription_id}`);
        const nowPlan = findPlan(sub.items?.data?.[0]?.price?.lookup_key)?.id ?? null;
        const status = sub.schedule ? "pending" : nowPlan === c.to_plan ? "applied" : "released";
        await db.from("subscription_changes").update({ status, updated_at: new Date().toISOString() }).eq("subscription_id", c.subscription_id);
        if (status !== "pending") changed++;
        if (status === "applied") {
          await recordPlanEvent({
            userId: c.user_id as string,
            subscriptionId: c.subscription_id as string,
            event: "downgrade_completed",
            fromPlan: c.from_plan as string,
            toPlan: c.to_plan as string,
            source: "reconcile",
            ref: `applied:${c.stripe_schedule_id}`,
          });
        }
      } catch (err) {
        fail(`change for ${c.subscription_id}`, err);
      }
    }

    // 4. Undelivered webhooks in the last 24 h.
    let undelivered: StripeObject[] = [];
    try {
      const since = Math.floor(Date.now() / 1000) - 24 * 3600;
      const events = await stripe("GET", "events", { delivery_success: "false", "created[gte]": since, limit: 50 });
      undelivered = events.data ?? [];
    } catch (err) {
      fail("listing undelivered events", err);
    }
    if (undelivered.length || errors.length) {
      await sendEmails([{
        template: "admin",
        email: {
          to: Deno.env.get("ALERT_EMAIL") ?? ADMIN_EMAIL,
          subject: `${SITE_NAME} billing check: ${errors.length ? `${errors.length} error(s)` : ""}${errors.length && undelivered.length ? ", " : ""}${undelivered.length ? `${undelivered.length} missed Stripe event(s)` : ""}`,
          message:
            `Daily billing check at ${new Date().toISOString()}.\nChecked ${checked}, changed ${changed}.\n` +
            (errors.length ? `\nErrors:\n${errors.map((e) => `- ${e}`).join("\n")}\n` : "") +
            (undelivered.length ? `\nStripe couldn't deliver these events to the webhook:\n${undelivered.map((e) => `- ${e.id} ${e.type}`).join("\n")}\n` : ""),
        },
      }]);
    }

    await db.from("billing_runs").insert({ checked, changed, errors: errors.length ? errors : null });
    return json(req, 200, { ok: true, checked, changed, errors });
  } catch (err) {
    await db.from("billing_runs").insert({ checked, changed, errors: [String(err)] }).then(() => undefined, () => undefined);
    if (err instanceof HttpError) return json(req, err.status, { error: err.message });
    console.error("billing-reconcile failed:", err);
    return json(req, 500, { error: "Something went wrong." });
  }
});
