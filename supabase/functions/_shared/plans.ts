/* Plan-state helpers shared by the billing functions and the webhook: the member's live subscription,
   the plan-event log, and the "switch to a lower plan at period end" schedule.
   Plans come only from the catalog (./catalog.ts); nothing here names a plan id. */

import { serviceClient } from "./common.ts";
import { type Agreement, agreementsFor, findPlan, planByLookupKey, type Plan } from "./catalog.ts";
import { HttpError, LIVE_STATUSES, saveSubscription, type StripeObject, stripe } from "./stripe.ts";

export { LIVE_STATUSES };

export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan: string;
  price_lookup_key: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

/** The member's live subscription row, newest first, or null. */
export async function liveSubscriptionFor(userId: string): Promise<SubscriptionRow | null> {
  const { data } = await serviceClient()
    .from("subscriptions")
    .select("id, user_id, plan, price_lookup_key, status, current_period_end, cancel_at_period_end")
    .eq("user_id", userId)
    .in("status", LIVE_STATUSES)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as SubscriptionRow | null) ?? null;
}

/** The member's subscription row by id, checked to belong to the member (404 otherwise). */
export async function ownedSubscription(userId: string, subscriptionId: string): Promise<SubscriptionRow> {
  if (!/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) throw new HttpError(400, "Unknown subscription.");
  const { data } = await serviceClient()
    .from("subscriptions")
    .select("id, user_id, plan, price_lookup_key, status, current_period_end, cancel_at_period_end")
    .eq("id", subscriptionId)
    .maybeSingle();
  if (!data || data.user_id !== userId) throw new HttpError(404, "Unknown subscription.");
  return data as SubscriptionRow;
}

export type PlanEvent =
  | "subscribed"
  | "upgraded"
  | "downgraded"
  | "cancelled"
  | "resumed"
  | "undo_downgrade"
  | "downgrade_completed"
  | "payment_failed"
  | "payment_recovered"
  | "purchased";

export interface PlanEventInput {
  userId: string;
  subscriptionId?: string | null;
  event: PlanEvent;
  fromPlan?: string | null;
  toPlan?: string | null;
  reason?: string | null;
  source: "member" | "webhook" | "staff" | "reconcile";
  amountCents?: number | null;
  effectiveAt?: string | null;
  catalogVersion?: string | null;
  /** Stripe object id (event, invoice, schedule or session). Same ref twice is written once. */
  ref?: string | null;
}

/** Appends to plan_events (the CRM-facing change log). Never throws into the caller's flow. */
export async function recordPlanEvent(e: PlanEventInput) {
  const row = {
    user_id: e.userId,
    subscription_id: e.subscriptionId ?? null,
    event: e.event,
    from_plan: e.fromPlan ?? null,
    to_plan: e.toPlan ?? null,
    reason: e.reason ?? null,
    source: e.source,
    amount_cents: e.amountCents ?? null,
    effective_at: e.effectiveAt ?? null,
    catalog_version: e.catalogVersion ?? null,
    ref: e.ref ?? null,
  };
  const db = serviceClient();
  const { error } = e.ref
    ? await db.from("plan_events").upsert(row, { onConflict: "ref", ignoreDuplicates: true })
    : await db.from("plan_events").insert(row);
  if (error) console.error("plan_events write failed:", error.message, row);
}

/** Active Stripe price id for a paid catalog plan, or 503 when stripe-sync hasn't made it yet. */
export async function priceIdFor(plan: Plan): Promise<string> {
  if (!plan.lookup_key) throw new HttpError(400, `${plan.name} doesn't need a payment.`);
  const prices = await stripe("GET", "prices", { lookup_keys: [plan.lookup_key], active: "true", limit: 1 });
  const price = prices.data?.[0];
  if (!price) throw new HttpError(503, `${plan.name} isn't available for online payment yet. Please contact us.`);
  return price.id as string;
}

export const planOf = (sub: StripeObject): Plan | undefined =>
  planByLookupKey(sub.items?.data?.[0]?.price?.lookup_key) ?? findPlan(sub.metadata?.plan);

/** Ends a subscription's pending schedule (if any) and marks the change released. */
export async function releaseSchedule(userId: string, scheduleId: string | null | undefined, reason: string) {
  if (!scheduleId) return;
  try {
    await stripe("POST", `subscription_schedules/${scheduleId}/release`);
  } catch (err) {
    // Already released or the subscription ended: nothing to undo.
    console.warn(`release ${scheduleId} failed:`, err instanceof Error ? err.message : err);
  }
  await serviceClient()
    .from("subscription_changes")
    .update({ status: "released", updated_at: new Date().toISOString() })
    .eq("stripe_schedule_id", scheduleId)
    .eq("status", "pending");
  void reason;
}

/**
 * Downgrade: keep the current plan to the end of the paid period, then switch to `target`.
 * Uses a Stripe subscription schedule (phase 1 = current price to period end, phase 2 = target after),
 * so the member keeps every feature until then and the switch happens on Stripe's clock.
 * Returns the effective date (ISO).
 */
export async function scheduleDowngrade(
  row: SubscriptionRow,
  target: Plan,
  source: "member" | "staff",
  reason?: string | null,
): Promise<string> {
  let sub = await stripe("GET", `subscriptions/${row.id}`);
  if (sub.schedule) await releaseSchedule(row.user_id, sub.schedule as string, "replace");
  const priceId = await priceIdFor(target);
  // Picking a lower plan after cancelling means "switch, don't end": the cancellation is cleared first, otherwise
  // the subscription would still end on the date the switch is meant to happen.
  if (sub.cancel_at_period_end) {
    sub = await stripe("POST", `subscriptions/${row.id}`, { cancel_at_period_end: "false" }, `gg-uncancel-${row.id}-${Date.now()}`);
    await saveSubscription(sub);
  }
  const schedule = await stripe("POST", "subscription_schedules", { from_subscription: row.id });
  const phase = schedule.phases?.[0];
  const endSeconds = (phase?.end_date as number | undefined) ?? sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  if (!endSeconds) throw new HttpError(502, "Stripe didn't say when this plan renews. Please try again.");
  const currentPrice = sub.items?.data?.[0]?.price?.id as string;
  await stripe("POST", `subscription_schedules/${schedule.id}`, {
    end_behavior: "release",
    phases: [
      { items: [{ price: currentPrice, quantity: 1 }], start_date: phase?.start_date, end_date: endSeconds, proration_behavior: "none" },
      // One billing period on the new plan, then the schedule ends (end_behavior: release). Said outright, not left to a default.
      { items: [{ price: priceId, quantity: 1 }], iterations: 1, proration_behavior: "none" },
    ],
    metadata: { gg_user_id: row.user_id, to_plan: target.id },
  });
  const effectiveAt = new Date(endSeconds * 1000).toISOString();
  const db = serviceClient();
  await db.from("subscription_changes").upsert(
    {
      subscription_id: row.id,
      user_id: row.user_id,
      from_plan: row.plan,
      to_plan: target.id,
      stripe_schedule_id: schedule.id,
      effective_at: effectiveAt,
      status: "pending",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "subscription_id" },
  );
  await recordPlanEvent({
    userId: row.user_id,
    subscriptionId: row.id,
    event: "downgraded",
    fromPlan: row.plan,
    toPlan: target.id,
    reason: reason ?? null,
    source,
    effectiveAt,
    ref: `schedule:${schedule.id}`,
  });
  return effectiveAt;
}

/** A short, safe reason string: one of the cancel chips or "other:<text>" (max 500 characters). */
export function cleanReason(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  if (["too-expensive", "not-using", "missing-features", "other"].includes(raw)) return raw;
  if (raw.startsWith("other:")) return `other:${raw.slice(6).trim().slice(0, 500)}`;
  return null;
}

/** An agreement the member accepted, with the name they typed to sign it when the agreement asks for one. */
export type AcceptedAgreement = Agreement & { signedName?: string };

/** The typed name as it is saved: trimmed, inner spaces collapsed. "" when it can't be a full name. */
export function cleanSignedName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const name = raw.replace(/\s+/g, " ").trim();
  return name.length >= 3 && name.length <= 120 && /[A-Za-z\u00C0-\uFFFF]/.test(name) ? name : "";
}

/**
 * A plan's extra agreements (a waiver), checked against what the member ticked: `raw` is {agreementId: version}.
 * Every agreement the plan lists must be there at its current catalog version, so a member who had the page open
 * while the text changed is asked again. An agreement with "signature": "typed-name" also needs the member's typed
 * full legal name in `rawSignatures` ({agreementId: name}). Returns the agreements to record (empty for most plans).
 */
export function requireAgreements(plan: Plan, raw: unknown, rawSignatures?: unknown): AcceptedAgreement[] {
  const needed = agreementsFor(plan);
  if ((plan.agreements?.length ?? 0) !== needed.length) {
    // The plan names an agreement the catalog doesn't define: refuse rather than sell without it.
    throw new HttpError(503, `${plan.name} isn't available yet. Please contact us.`);
  }
  const given = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const names = rawSignatures && typeof rawSignatures === "object" ? (rawSignatures as Record<string, unknown>) : {};
  return needed.map((a) => {
    if (given[a.id] !== a.version) {
      throw new HttpError(400, given[a.id] ? `The ${a.title} was updated. Reload the page and agree to it again.` : `Please agree to the ${a.title} first.`);
    }
    if (a.signature !== "typed-name") return a;
    const signedName = cleanSignedName(names[a.id]);
    if (!signedName) throw new HttpError(400, `Please sign the ${a.title} with your full legal name first.`);
    return { ...a, signedName };
  });
}

/** Writes one agreement_acceptances row per agreement. A plan that needs a waiver is not sold unless this is saved. */
export async function recordAgreements(userId: string, plan: Plan, agreements: AcceptedAgreement[], source: "checkout" | "change-plan") {
  if (!agreements.length) return;
  // signed_name is sent only when there is one, so plans without a typed signature don't need that column.
  const { error } = await serviceClient()
    .from("agreement_acceptances")
    .insert(agreements.map((a) => ({ user_id: userId, agreement_id: a.id, version: a.version, plan: plan.id, source, ...(a.signedName ? { signed_name: a.signedName } : {}) })));
  if (error) {
    console.error("agreement_acceptances write failed:", error.message);
    throw new HttpError(503, `${plan.name} isn't available yet. Please contact us.`);
  }
}

/** "id@version,id@version" for Stripe metadata, so the subscription itself says which waiver was accepted. */
export const agreementsLabel = (agreements: Agreement[]) => agreements.map((a) => `${a.id}@${a.version}`).join(",");

/**
 * Saves a member's acceptance of the Terms of Service on their profile: version, time and, when the Terms are
 * signed with a typed name, that name. Used when a member agrees again for a new plan. Never throws: the plan
 * change it follows has already happened. The name needs profiles.terms_signed_name (migration 20261230000000);
 * without that column the version and time are still saved.
 */
export async function saveTermsAcceptance(userId: string, version: string, rawSignedName: unknown) {
  try {
    const accepted = { terms_version: version, terms_accepted_at: new Date().toISOString() };
    const signedName = cleanSignedName(rawSignedName);
    const db = serviceClient();
    if (signedName) {
      const { error } = await db.from("profiles").update({ ...accepted, terms_signed_name: signedName }).eq("id", userId);
      if (!error) return;
    }
    await db.from("profiles").update(accepted).eq("id", userId);
  } catch (err) {
    console.error("saveTermsAcceptance", err);
  }
}
