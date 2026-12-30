// Stripe → us: subscription, schedule, invoice and one-time purchase changes, signature-checked with
// STRIPE_WEBHOOK_SECRET. Events can arrive late, twice or out of order, so each one re-reads the object from Stripe
// and saves it as it is now. Plan changes are also logged in plan_events (once per Stripe event id).
// Endpoint: https://gbiribpgeolhwfsduluy.supabase.co/functions/v1/stripe-webhook (verify_jwt off: Stripe has no JWT).

import { ADMIN_EMAIL, branded, json, preflight, sendEmails, serviceClient, SITE_NAME } from "../_shared/common.ts";
import { EMAILS, staffCopy } from "../_shared/email.ts";
import { memberFields, staffDateTime } from "../_shared/member.ts";
import { defaultFreePlan, findItem, findPlan, formatAmount } from "../_shared/catalog.ts";
import { LIVE_STATUSES, HttpError, saveInvoice, saveSubscription, type StripeObject, stripe, verifyWebhook } from "../_shared/stripe.ts";
import { planOf as catalogPlanOf, recordPlanEvent } from "../_shared/plans.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, 405, { error: "Use POST" });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  if (!secret || !Deno.env.get("STRIPE_SECRET_KEY")) return json(req, 404, { error: "Not found" });
  if (Number(req.headers.get("Content-Length") ?? 0) > 262144) return json(req, 413, { error: "Too large" });

  const payload = await req.text();
  const event = await verifyWebhook(payload, req.headers.get("Stripe-Signature"), secret, Math.floor(Date.now() / 1000));
  if (!event?.id || !event.type) return json(req, 400, { error: "Invalid signature" });

  try {
    // Stripe can deliver an event more than once. Each one is applied once (it is recorded below only after it
    // succeeded, so a failed attempt is still retried); this also keeps the welcome email from going out twice.
    const { data: done } = await serviceClient().from("stripe_events").select("id").eq("id", event.id).maybeSingle();
    if (done) return json(req, 200, { received: true, duplicate: true });
    const obj: StripeObject = event.data?.object ?? {};
    if (event.type === "checkout.session.completed" && typeof obj.subscription === "string") {
      const userId = await handleSubscription(obj.subscription, event.type, event.id);
      if (userId) await welcome(userId, obj.metadata?.plan);
    } else if (event.type === "checkout.session.completed" && obj.mode === "payment" && typeof obj.invoice === "string") {
      // One-time item: the invoice is the receipt and shows in the payment history.
      await saveInvoice(obj.invoice);
      await handlePurchase(obj.invoice, obj.metadata?.item, event.id);
    } else if (event.type.startsWith("customer.subscription.") && typeof obj.id === "string") {
      await handleSubscription(obj.id, event.type, event.id);
    } else if (event.type.startsWith("subscription_schedule.") && typeof obj.id === "string") {
      await handleSchedule(obj.id, event.id);
    } else if (event.type === "invoice.payment_failed" && typeof obj.id === "string") {
      await saveInvoice(obj.id);
      await handlePaymentFailed(obj.id);
    } else if (event.type === "invoice.paid" && typeof obj.id === "string") {
      await saveInvoice(obj.id);
      await handlePaymentRecovered(obj.id);
    } else if (event.type.startsWith("invoice.") && typeof obj.id === "string") {
      await saveInvoice(obj.id);
    }
    await serviceClient().from("stripe_events").upsert({ id: event.id, type: event.type }, { onConflict: "id", ignoreDuplicates: true });
    return json(req, 200, { received: true });
  } catch (err) {
    // A 5xx makes Stripe retry later.
    console.error(`stripe-webhook ${event.type} ${event.id} failed:`, err instanceof HttpError ? err.message : err);
    return json(req, 500, { error: "Try again" });
  }
});

/** Re-reads a subscription from Stripe, saves it, and logs subscribed / upgraded / downgrade_completed. */
async function handleSubscription(id: string, eventType: string, eventId: string): Promise<string | null> {
  const db = serviceClient();
  const { data: before } = await db.from("subscriptions").select("plan, status").eq("id", id).maybeSingle();
  const sub = await stripe("GET", `subscriptions/${id}`);
  const userId = await saveSubscription(sub);
  if (!userId) return null;
  const now = catalogPlanOf(sub)?.id ?? null;
  await finishScheduledChange(sub, now);
  if (eventType === "customer.subscription.created") {
    await recordPlanEvent({ userId, subscriptionId: id, event: "subscribed", toPlan: now, source: "webhook", ref: eventId, amountCents: sub.items?.data?.[0]?.price?.unit_amount ?? null });
  } else if (before?.plan && now && before.plan !== now && LIVE_STATUSES.includes(sub.status)) {
    const upgraded = (catalogPlanOf(sub)?.amount ?? 0) > (findPlan(before.plan)?.amount ?? 0);
    await recordPlanEvent({
      userId,
      subscriptionId: id,
      event: upgraded ? "upgraded" : "downgrade_completed",
      fromPlan: before.plan,
      toPlan: now,
      source: "webhook",
      ref: eventId,
      effectiveAt: new Date().toISOString(),
    });
  } else if (eventType === "customer.subscription.deleted" && before?.plan && LIVE_STATUSES.includes(before.status as string)) {
    // The paid plan ended (cancelled at period end) or the subscription lapsed.
    await recordPlanEvent({ userId, subscriptionId: id, event: "downgrade_completed", fromPlan: before.plan, toPlan: defaultFreePlan()?.id ?? null, source: "webhook", ref: eventId });
  }
  return userId;
}

/**
 * A scheduled downgrade has happened once the subscription is on the plan it was scheduled for. The change is marked
 * applied (so the account page stops showing it as pending) and the schedule, which Stripe would keep attached for
 * one more billing period, is released: a subscription under a schedule refuses a plain cancel.
 */
async function finishScheduledChange(sub: StripeObject, planNow: string | null) {
  if (!planNow) return;
  const db = serviceClient();
  const { data: change } = await db.from("subscription_changes").select("to_plan, stripe_schedule_id").eq("subscription_id", sub.id).eq("status", "pending").maybeSingle();
  if (!change || change.to_plan !== planNow) return;
  await db.from("subscription_changes").update({ status: "applied", updated_at: new Date().toISOString() }).eq("subscription_id", sub.id);
  if (sub.schedule) {
    await stripe("POST", `subscription_schedules/${sub.schedule}/release`).catch((err) => console.warn(`release ${sub.schedule} after its change failed:`, err instanceof Error ? err.message : err));
  }
}

/** A subscription schedule changed: keep the pending change row in step and re-read its subscription. */
async function handleSchedule(id: string, eventId: string) {
  const schedule = await stripe("GET", `subscription_schedules/${id}`);
  const status = schedule.status === "active" ? "pending" : schedule.status === "not_started" ? "pending" : "released";
  await serviceClient()
    .from("subscription_changes")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("stripe_schedule_id", id)
    .neq("status", "applied");
  if (typeof schedule.subscription === "string") {
    await handleSubscription(schedule.subscription, "subscription_schedule.updated", `sched:${eventId}`);
  }
}

/** invoice.payment_failed on a subscription invoice: one payment_failed per invoice. */
async function handlePaymentFailed(invoiceId: string) {
  const db = serviceClient();
  const { data: inv } = await db.from("invoices").select("user_id, subscription_id, total").eq("id", invoiceId).maybeSingle();
  if (!inv?.subscription_id) return;
  await recordPlanEvent({
    userId: inv.user_id as string,
    subscriptionId: inv.subscription_id as string,
    event: "payment_failed",
    source: "webhook",
    amountCents: inv.total as number,
    ref: `failed:${invoiceId}`,
  });
}

/** A paid invoice after a failed one clears the failure (once). */
async function handlePaymentRecovered(invoiceId: string) {
  const db = serviceClient();
  const { data: inv } = await db.from("invoices").select("user_id, subscription_id").eq("id", invoiceId).maybeSingle();
  if (!inv?.subscription_id) return;
  const { data: failed } = await db.from("plan_events").select("id").eq("subscription_id", inv.subscription_id).eq("event", "payment_failed").limit(1).maybeSingle();
  const { data: recovered } = await db.from("plan_events").select("id").eq("subscription_id", inv.subscription_id).eq("event", "payment_recovered").limit(1).maybeSingle();
  if (!failed || recovered) return;
  await recordPlanEvent({ userId: inv.user_id as string, subscriptionId: inv.subscription_id as string, event: "payment_recovered", source: "webhook", ref: `recovered:${invoiceId}` });
}

/** One-time item purchase: logs "purchased" with the item's feature flags in reason. */
async function handlePurchase(invoiceId: string, itemId: string | undefined, eventId: string) {
  const db = serviceClient();
  const { data: inv } = await db.from("invoices").select("user_id, total").eq("id", invoiceId).maybeSingle();
  if (!inv?.user_id) return;
  const item = findItem(itemId);
  await recordPlanEvent({
    userId: inv.user_id as string,
    event: "purchased",
    toPlan: null,
    reason: item ? `item:${item.id};grants:${item.grants.join(",")}` : null,
    source: "webhook",
    amountCents: inv.total as number,
    ref: `purchase:${eventId}`,
  });
  const { data: profile } = await db.from("profiles").select("email, full_name").eq("id", inv.user_id).maybeSingle();
  if (profile?.email && item) {
    const sent = EMAILS.purchase({ name: profile.full_name as string | null, itemName: item.name });
    await sendEmails([
      { template: "user", email: { to: profile.email, toName: (profile.full_name as string) ?? "", ...branded(sent) } },
      {
        template: "admin",
        email: {
          to: ADMIN_EMAIL,
          ...branded(
            staffCopy(sent, {
              subject: `${SITE_NAME} purchase: ${item.name}`,
              what: `New purchase: ${item.name}`,
              sections: [
                { title: "Purchase", fields: [["Item", item.name], ["Amount", formatAmount(inv.total as number)], ["Paid", staffDateTime()]] },
                { title: "Member", fields: await memberFields(inv.user_id as string).catch(() => []) },
              ],
            }),
          ),
          replyTo: profile.email,
        },
      },
    ]);
  }
}

/** Plans whose welcome says Brandon will contact the member: the ones with a headline 1-on-1, or an agreement (Custom Training). */
const needsContact = (planId: string | undefined) => {
  const p = findPlan(planId);
  return Boolean(p?.spotlight || p?.agreements?.length);
};

/** Welcome email to the new paying member, and a notice to VF Tech. Best-effort. */
async function welcome(userId: string, plan: string | undefined) {
  const { data: profile } = await serviceClient().from("profiles").select("email, full_name").eq("id", userId).maybeSingle();
  if (!profile?.email) return;
  const name = (profile.full_name as string | null) ?? "";
  const planName = findPlan(plan)?.name ?? "paid";
  const sent = EMAILS.welcomePaid({ name, planId: plan });
  await sendEmails([
    { template: "user", email: { to: profile.email, toName: name, ...branded(sent) } },
    {
      template: "admin",
      email: {
        to: ADMIN_EMAIL,
        ...branded(
          staffCopy(sent, {
            subject: `New paid ${SITE_NAME} ${planName} subscription`,
            what: `New paid ${planName} subscription`,
            sections: [{ title: "Member", fields: await memberFields(userId).catch(() => []) }],
            tip: needsContact(plan) ? `${planName} includes time with Brandon, and the email below tells them he will contact them directly.` : undefined,
          }),
        ),
        replyTo: profile.email,
      },
    },
  ]);
}
