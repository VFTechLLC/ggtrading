// POST {subscription} from its owner.
// Undoes a pending change: a scheduled downgrade or step-down is released (the schedule is dropped, the plan
// continues at the current price), a plain cancellation is un-cancelled (cancel_at_period_end: false).

import { json, preflight, requestUser, serviceClient } from "../_shared/common.ts";
import { HttpError, saveSubscription, stripe } from "../_shared/stripe.ts";
import { ownedSubscription, recordPlanEvent, releaseSchedule } from "../_shared/plans.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, 405, { error: "Use POST" });
  try {
    const user = await requestUser(req);
    if (!user) return json(req, 401, { error: "Please sign in first." });

    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      // handled below
    }
    const row = await ownedSubscription(user.id, String(body.subscription ?? ""));
    const db = serviceClient();
    const { data: change } = await db
      .from("subscription_changes")
      .select("subscription_id, from_plan, to_plan, stripe_schedule_id, status")
      .eq("subscription_id", row.id)
      .eq("status", "pending")
      .maybeSingle();

    if (change) {
      await releaseSchedule(user.id, change.stripe_schedule_id as string, "undo");
      await recordPlanEvent({
        userId: user.id,
        subscriptionId: row.id,
        event: "undo_downgrade",
        fromPlan: change.from_plan as string,
        toPlan: change.to_plan as string,
        source: "member",
        ref: `undo:${change.stripe_schedule_id}`,
      });
      return json(req, 200, { ok: true, undid: "change" });
    }

    if (row.cancel_at_period_end) {
      const sub = await stripe("POST", `subscriptions/${row.id}`, { cancel_at_period_end: "false" }, `gg-resume-${row.id}-${Date.now()}`);
      await saveSubscription(sub);
      await recordPlanEvent({
        userId: user.id,
        subscriptionId: row.id,
        event: "resumed",
        fromPlan: row.plan,
        toPlan: row.plan,
        source: "member",
        ref: `resume:${row.id}:${Date.now()}`,
      });
      return json(req, 200, { ok: true, undid: "cancel" });
    }

    return json(req, 200, { ok: true, nothing: true });
  } catch (err) {
    if (err instanceof HttpError) return json(req, err.status, { error: err.message });
    console.error("billing-resume failed:", err);
    return json(req, 500, { error: "Something went wrong. Please try again." });
  }
});
