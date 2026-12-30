/* One resolver answers "what plan is this member on?" for every screen (spec §2), and one function says what each
   plan card's button does (§2.1). Both are driven by shared/catalog.json: any number of plans, "higher" = larger amount.
   No plan id is named here. */

import { findPlan, formatAmount, priceLabel, rank, stepDownFrom } from "@shared/catalog";
import type { PortalData, PlanChange, Subscription } from "../config/types";

export type PlanState =
  | { kind: "anon" }
  | { kind: "loading" }
  | { kind: "none"; removedPlan?: string }
  | { kind: "on_plan"; plan: string }
  | { kind: "pending"; plan: string }
  | { kind: "active"; plan: string; subscription: Subscription; renewsAt: string | null; cancelAtPeriodEnd: boolean; change?: PlanChange }
  | { kind: "past_due"; plan: string; subscription: Subscription };

export const isPaid = (id: string | null | undefined) => (findPlan(id)?.amount ?? 0) > 0;
export { rank, stepDownFrom, formatAmount };
export const planName = (id: string | null | undefined) => findPlan(id)?.name ?? (id ? id : "");
/** "$79/mo", or "Free". */
export const planPriceLabel = (id: string | null | undefined) => priceLabel(id, true);
/** "Jan 28, 2027" in the viewer's own time zone; `empty` when there is no date. The one date format the portal uses. */
export const formatDate = (iso: string | null | undefined, empty = "") =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : empty;

export const PENDING_WINDOW_DAYS = 7;

export async function loadPlanState(data: PortalData, userId: string | null, opts: { hasIntent: boolean }): Promise<PlanState> {
  if (!userId) return { kind: "anon" };
  try {
    const [subs, profile] = await Promise.all([data.liveSubscriptions(userId), data.profile(userId)]);
    const sub = subs[0];
    if (sub) {
      if (sub.status === "past_due" || sub.status === "unpaid" || sub.status === "incomplete") return { kind: "past_due", plan: sub.plan, subscription: sub };
      const change = (await data.pendingChange(sub.id).catch(() => null)) ?? undefined;
      return {
        kind: "active",
        plan: sub.plan,
        subscription: sub,
        renewsAt: sub.current_period_end,
        cancelAtPeriodEnd: sub.cancel_at_period_end,
        // A change is pending only until the subscription is on the plan it was scheduled for.
        change: change?.status === "pending" && change.to_plan !== sub.plan ? change : undefined,
      };
    }
    const saved = profile?.plan ?? null;
    if (!saved) return { kind: "none" };
    if (!findPlan(saved)) return { kind: "none", removedPlan: saved };
    if (!isPaid(saved)) return { kind: "on_plan", plan: saved };
    // A paid plan saved with no subscription: payment was never finished. Pending for a week or while an intent is held.
    const age = profile?.created_at ? (Date.now() - new Date(profile.created_at).getTime()) / 86400000 : 99;
    if (opts.hasIntent || age < PENDING_WINDOW_DAYS) return { kind: "pending", plan: saved };
    return { kind: "none" };
  } catch (err) {
    console.error("Loading plan state failed:", err);
    throw err;
  }
}

/** The plan a member is on right now (free or paid), for marking its card. A plan they picked but never paid for is not it. */
export const currentPlanId = (state: PlanState): string | null =>
  state.kind === "on_plan" || state.kind === "active" || state.kind === "past_due" ? state.plan : null;

export type PlanAction =
  | "signup"
  | "checkout"
  | "finish-checkout"
  | "none"
  | "upgrade"
  | "downgrade"
  | "stepdown"
  | "keep"
  | "undo"
  | "fix-payment"
  | "free";

export interface PlanButtonInfo {
  label: string;
  action: PlanAction;
  disabled: boolean;
  /** Visual weight: the current/primary plan uses "primary", the step-down "ghost", others "outline". */
  variant: "primary" | "outline" | "ghost";
}

const fmt = formatDate;

/** Spec §2.1: what the card for `planId` says and does for a member in `state`. */
export function planButtonFor(state: PlanState, planId: string): PlanButtonInfo {
  const target = findPlan(planId);
  const name = target?.name ?? planId;
  const tAmount = target?.amount ?? 0;
  switch (state.kind) {
    case "loading":
      return { label: "…", action: "none", disabled: true, variant: "outline" };
    case "anon":
      return { label: target?.cta ?? `Join ${name}`, action: "signup", disabled: !target, variant: target?.highlight ? "primary" : "outline" };
    case "none":
    case "on_plan":
      if (state.kind === "on_plan" && planId === state.plan) return { label: "Current plan", action: "none", disabled: true, variant: "outline" };
      if (tAmount > 0) return { label: `Upgrade to ${name}`, action: "checkout", disabled: false, variant: target?.highlight ? "primary" : "outline" };
      return { label: `Choose ${name}`, action: "free", disabled: false, variant: "outline" };
    case "pending":
      if (planId === state.plan) return { label: `Finish your ${name} sign-up`, action: "finish-checkout", disabled: false, variant: "primary" };
      return tAmount > 0 ? { label: `Upgrade to ${name}`, action: "checkout", disabled: false, variant: "outline" } : { label: `Choose ${name}`, action: "free", disabled: false, variant: "outline" };
    case "past_due":
      return tAmount > 0 ? { label: "Update payment method", action: "fix-payment", disabled: false, variant: "outline" } : { label: name, action: "none", disabled: true, variant: "outline" };
    case "active": {
      const sAmount = rank(state.plan);
      if (planId === state.plan) {
        if (state.cancelAtPeriodEnd) return { label: `Keep ${name}`, action: "keep", disabled: false, variant: "primary" };
        return { label: "Current plan", action: "none", disabled: true, variant: "primary" };
      }
      if (state.change && planId === state.change.to_plan) {
        return { label: `Changing to ${planName(planId)} on ${fmt(state.change.effective_at)} · Undo`, action: "undo", disabled: false, variant: "outline" };
      }
      if (tAmount > sAmount) return { label: `Upgrade to ${name}`, action: "upgrade", disabled: false, variant: target?.highlight ? "primary" : "outline" };
      if (tAmount > 0 && tAmount < sAmount) return { label: `Switch to ${name} on ${fmt(state.renewsAt)}`, action: "downgrade", disabled: false, variant: "outline" };
      if (tAmount === 0) return { label: `Step down to ${name}`, action: "stepdown", disabled: false, variant: "ghost" };
      return { label: name, action: "none", disabled: true, variant: "outline" };
    }
  }
}

