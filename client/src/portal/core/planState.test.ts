import { describe, expect, it } from "vitest";
import type { Subscription } from "../config/types";
import { PLANS } from "@shared/catalog";
import { planButtonFor, type PlanState } from "./planState";

const sub = (plan: string, extra: Partial<Subscription> = {}): Subscription => ({
  id: "sub_test",
  user_id: "u",
  plan,
  price_lookup_key: `gg_${plan}_monthly`,
  status: "active",
  current_period_end: "2027-01-28T00:00:00.000Z",
  cancel_at_period_end: false,
  ...extra,
});

const active = (plan: string, extra: Partial<PlanState & { kind: "active" }> = {}): PlanState => ({
  kind: "active",
  plan,
  subscription: sub(plan),
  renewsAt: "2027-01-28T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  ...extra,
});

describe("planButtonFor (spec §2.1)", () => {
  it("signed-out: catalog CTA starts sign-up", () => {
    expect(planButtonFor({ kind: "anon" }, "pro")).toMatchObject({ label: "Go Pro", action: "signup" });
    expect(planButtonFor({ kind: "anon" }, "free")).toMatchObject({ label: "Get Started", action: "signup" });
    expect(planButtonFor({ kind: "anon" }, "eliteplus")).toMatchObject({ label: "Unlock Elite Plus", action: "signup", variant: "primary" });
    expect(planButtonFor({ kind: "anon" }, "free")).toMatchObject({ action: "signup" });
  });

  it("no plan: paid cards upgrade, free card joins", () => {
    expect(planButtonFor({ kind: "none" }, "elite").action).toBe("checkout");
    expect(planButtonFor({ kind: "none" }, "free").action).toBe("free");
  });

  it("on Pro: your plan, step down, upgrade", () => {
    const s = active("pro");
    expect(planButtonFor(s, "pro")).toMatchObject({ label: "Current plan", disabled: true });
    // A free member's own card is marked too, not offered as a choice.
    const basic: PlanState = { kind: "on_plan", plan: "free" };
    expect(planButtonFor(basic, "free")).toMatchObject({ label: "Current plan", action: "none", disabled: true });
    expect(planButtonFor(basic, "pro")).toMatchObject({ action: "checkout", disabled: false });
    expect(planButtonFor(s, "free").label).toBe("Step down to Basic");
    expect(planButtonFor(s, "eliteplus").label).toBe("Upgrade to Elite Plus");
    expect(planButtonFor(s, "elite").label).toBe("Upgrade to Elite");
  });

  it("on Elite: cheaper paid plan switches on the renewal date", () => {
    expect(planButtonFor(active("elite"), "pro").label).toBe("Switch to Pro on Jan 28, 2027");
  });

  it("cancelled: the current plan offers Keep", () => {
    expect(planButtonFor(active("pro", { cancelAtPeriodEnd: true }), "pro")).toMatchObject({ label: "Keep Pro", action: "keep" });
  });

  it("scheduled downgrade: target card shows the date and Undo", () => {
    const change = { subscription_id: "sub_test", from_plan: "elite", to_plan: "pro", effective_at: "2027-01-28T00:00:00.000Z", status: "pending" as const };
    expect(planButtonFor(active("elite", { change }), "pro")).toMatchObject({ action: "undo" });
  });

  it("past due: paid cards send people to update their card", () => {
    const s: PlanState = { kind: "past_due", plan: "pro", subscription: sub("pro", { status: "past_due" }) };
    expect(planButtonFor(s, "elite")).toMatchObject({ label: "Update payment method", action: "fix-payment" });
  });

  it("a removed plan falls back to none, and every catalog plan still gets a button", () => {
    expect(planButtonFor({ kind: "none", removedPlan: "gold" }, "pro").action).toBe("checkout");
    for (const id of PLANS.map((p) => p.id)) expect(planButtonFor(active("elite"), id).label.length).toBeGreaterThan(0);
  });
});
