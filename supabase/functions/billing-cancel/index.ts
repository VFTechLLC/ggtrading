// POST {subscription: "sub_…", reason?, stepDownTo?} from its owner.
// Without stepDownTo: cancels at the end of the paid period (no refunds). The member keeps every feature until
// current_period_end; then the webhook (or the daily reconcile) drops them to the zero-price plan.
// With stepDownTo (a cheaper paid catalog plan): same timing, but switches to that plan at period end instead.
// reason is one of the cancel chips (too-expensive, not-using, missing-features, other) or "other:<text>".

import { json, serveMember } from "../_shared/common.ts";
import { findPlan, rank } from "../_shared/catalog.ts";
import { saveSubscription, stripe } from "../_shared/stripe.ts";
import { cleanReason, ownedSubscription, recordPlanEvent, releaseSchedule, scheduleDowngrade } from "../_shared/plans.ts";

serveMember("billing-cancel", async ({ req, user, body }) => {
  const id = String(body.subscription ?? "");
  const reason = cleanReason(body.reason);
  const row = await ownedSubscription(user.id, id);

  if (body.stepDownTo !== undefined && body.stepDownTo !== null && body.stepDownTo !== "") {
    const target = findPlan(String(body.stepDownTo));
    // Hidden plans (visible: false) are joined only from their private link, never as a step-down.
    if (!target || !target.visible || target.amount <= 0 || rank(target.id) >= rank(row.plan)) {
      return json(req, 400, { error: "Choose a lower plan to step down to." });
    }
    const effectiveAt = await scheduleDowngrade(row, target, "member", reason);
    await recordPlanEvent({
      userId: user.id,
      subscriptionId: id,
      event: "cancelled",
      fromPlan: row.plan,
      toPlan: target.id,
      reason,
      source: "member",
      effectiveAt,
      ref: `cancel:${id}:${Date.now()}`,
    });
    return json(req, 200, { ok: true, effective_at: effectiveAt, to_plan: target.id });
  }

  // A subscription under a schedule (a pending downgrade, or the month after one took effect) refuses
  // cancel_at_period_end, so the schedule is dropped first: cancelling replaces the scheduled change.
  const current = await stripe("GET", `subscriptions/${id}`);
  if (current.schedule) await releaseSchedule(user.id, current.schedule as string, "cancel");
  // The key carries the time: Stripe replays a repeated key for a day without doing anything, so a fixed key made
  // cancel → keep → cancel again look cancelled here while Stripe kept billing.
  const sub = await stripe("POST", `subscriptions/${id}`, { cancel_at_period_end: "true" }, `gg-cancel-${id}-${Date.now()}`);
  await saveSubscription(sub);
  const effectiveAt = row.current_period_end;
  await recordPlanEvent({
    userId: user.id,
    subscriptionId: id,
    event: "cancelled",
    fromPlan: row.plan,
    reason,
    source: "member",
    effectiveAt,
    ref: `cancel:${id}:${Date.now()}`,
  });
  return json(req, 200, { ok: true, effective_at: effectiveAt });
});
