// End-to-end plan flows: the real Edge Functions and the real client state resolver, against in-memory Supabase and
// Stripe doubles (tests/billing/harness.ts). Every flow a member can take from the pricing cards and the account
// page is played here, including the $399 Elite Plus tier, with no network and no money.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { boot, button, call, completeCheckout, DAY, db, deliver, events, goTo, profilePlan, reset, signUp, START, stateOf, stripeErrors, stripeState, subscribe, users } from "./harness";

beforeAll(boot);
beforeEach(reset);

const waiver = { agreements: { "custom-training-waiver": "2026-12-29" }, agreementSignatures: { "custom-training-waiver": "Test Member" } };

describe("subscribe", () => {
  it("free member → Checkout → paid plan shows on the account", async () => {
    const { m } = await subscribe("pro");
    const s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "pro", cancelAtPeriodEnd: false });
    expect(profilePlan(m)).toBe("pro");
    expect(events(m)).toEqual(["subscribed:>pro"]);
    expect(db.invoices.filter((i) => i.user_id === m.id)).toHaveLength(1);
    expect(db.invoices[0]).toMatchObject({ total: 7900, status: "paid", description: "GG Trading Pro (monthly)" });
  });

  it("works when Stripe's events arrive reversed and twice", async () => {
    const m = signUp();
    await call("billing-checkout", m, { kind: "plan", id: "eliteplus" });
    completeCheckout([...stripeState.sessions.keys()].pop()!);
    const statuses = await deliver((e) => [...e].reverse().concat(e));
    expect(statuses.every((s) => s === 200)).toBe(true);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "eliteplus" });
    expect(events(m)).toEqual(["subscribed:>eliteplus"]);
    expect(db.invoices).toHaveLength(1);
  });

  it("backing out of Checkout and starting again from another page works", async () => {
    const m = signUp();
    expect((await call("billing-checkout", m, { kind: "plan", id: "pro", returnTo: "/#pricing" })).status).toBe(200);
    // Back from Stripe without paying, then "Continue to payment" on the account page a minute later.
    await goTo(START + 60);
    const again = await call("billing-checkout", m, { kind: "plan", id: "pro", returnTo: "/account" });
    expect(stripeErrors()).toEqual([]);
    expect(again.status).toBe(200);
  });

  it("a paid plan can't be claimed through the free-plan endpoint", async () => {
    const m = signUp();
    const r = await call("membership", m, { plan: "eliteplus" });
    expect(r.status).toBe(400);
    expect(profilePlan(m)).toBeNull();
    expect((await call("membership", m, { plan: "free" })).status).toBe(200);
    expect(await stateOf(m)).toMatchObject({ kind: "on_plan", plan: "free" });
  });

  it("refuses a second subscription, a free plan and an unknown plan", async () => {
    const { m } = await subscribe("pro");
    expect((await call("billing-checkout", m, { kind: "plan", id: "elite" })).status).toBe(409);
    expect((await call("billing-checkout", m, { kind: "plan", id: "free" })).status).toBe(400);
    expect((await call("billing-checkout", m, { kind: "plan", id: "platinum" })).status).toBe(400);
    expect((await call("billing-checkout", null, { kind: "plan", id: "pro" })).status).toBe(401);
  });
});

describe("upgrade", () => {
  it("Pro → Elite Plus ($399) ten days in: shows the credit, charges the difference, restarts the month", async () => {
    const { m } = await subscribe("pro");
    await goTo(START + 10 * DAY);
    expect(await button(m, "eliteplus")).toMatchObject({ action: "upgrade", label: "Upgrade to Elite Plus" });

    const preview = await call("billing-change-plan", m, { mode: "preview", id: "eliteplus" });
    expect(stripeErrors()).toEqual([]);
    expect(preview.status).toBe(200);
    // 20 of 30 days of Pro unused: $79 × 2/3 = $52.67 credit; $399 − $52.67 = $346.33 today.
    expect(preview.body).toMatchObject({ new_month_cents: 39900, credit_cents: 5267, charge_today_cents: 34633 });
    expect(new Date(preview.body.next_charge_at).getTime() / 1000).toBe(START + 40 * DAY);

    const done = await call("billing-change-plan", m, { mode: "confirm", id: "eliteplus", termsVersion: "sim-terms", expectedChargeCents: preview.body.charge_today_cents });
    expect(done.status).toBe(200);
    await deliver();
    const s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "eliteplus" });
    expect(s.kind === "active" && new Date(s.renewsAt!).getTime() / 1000).toBe(START + 40 * DAY);
    expect(profilePlan(m)).toBe("eliteplus");
    expect(events(m)).toEqual(["subscribed:>pro", "upgraded:pro>eliteplus"]);
    expect(db.invoices.map((i) => i.total)).toEqual([7900, 34633]);
  });

  it("Pro → Elite → Elite Plus in steps", async () => {
    const { m } = await subscribe("pro");
    for (const plan of ["elite", "eliteplus"]) {
      await goTo(stripeState.now + 3 * DAY);
      const p = await call("billing-change-plan", m, { mode: "preview", id: plan });
      expect(p.status, `preview ${plan}`).toBe(200);
      const c = await call("billing-change-plan", m, { mode: "confirm", id: plan, termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents });
      expect(c.status, `confirm ${plan}`).toBe(200);
      await deliver();
      expect(await stateOf(m)).toMatchObject({ kind: "active", plan });
    }
  });

  it("a declined card changes nothing", async () => {
    const { m } = await subscribe("pro");
    const p = await call("billing-change-plan", m, { mode: "preview", id: "elite" });
    stripeState.declineNext = true;
    const c = await call("billing-change-plan", m, { mode: "confirm", id: "elite", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents });
    expect(c.status).toBe(402);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "pro" });
    expect(events(m)).toEqual(["subscribed:>pro"]);
  });

  it("after a declined card, trying again with a working card goes through", async () => {
    const { m } = await subscribe("pro");
    const p = await call("billing-change-plan", m, { mode: "preview", id: "eliteplus" });
    const body = { mode: "confirm", id: "eliteplus", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents };
    stripeState.declineNext = true;
    expect((await call("billing-change-plan", m, body)).status).toBe(402);
    await goTo(stripeState.now + 120); // the member fixes the card under Update payment method and comes back
    const again = await call("billing-change-plan", m, body);
    expect(again.status).toBe(200);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "eliteplus" });
  });

  it("refuses to confirm when the amount moved, without the Terms, or as a downgrade", async () => {
    const { m } = await subscribe("elite");
    const p = await call("billing-change-plan", m, { mode: "preview", id: "eliteplus" });
    expect((await call("billing-change-plan", m, { mode: "confirm", id: "eliteplus", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents - 500 })).status).toBe(409);
    expect((await call("billing-change-plan", m, { mode: "confirm", id: "eliteplus", expectedChargeCents: p.body.charge_today_cents })).status).toBe(400);
    expect((await call("billing-change-plan", m, { mode: "confirm", id: "pro", termsVersion: "sim-terms", expectedChargeCents: 0 })).status).toBe(409);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite" });
  });
});

describe("downgrade", () => {
  async function scheduled() {
    const { m, sub } = await subscribe("eliteplus");
    await goTo(START + 5 * DAY);
    expect(await button(m, "pro")).toMatchObject({ action: "downgrade" });
    const r = await call("billing-change-plan", m, { mode: "schedule", id: "pro" });
    expect(stripeErrors()).toEqual([]);
    expect(r.status).toBe(200);
    expect(new Date(r.body.effective_at).getTime() / 1000).toBe(START + 30 * DAY);
    await deliver();
    return { m, sub };
  }

  it("Elite Plus → Pro: keeps Elite Plus until renewal, then Pro at $79 with nothing left pending", async () => {
    const { m } = await scheduled();
    let s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "eliteplus", change: { to_plan: "pro", status: "pending" } });
    expect(await button(m, "pro")).toMatchObject({ action: "undo" });

    await goTo(START + 30 * DAY + 60);
    s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "pro" });
    expect(s.kind === "active" && s.change, "no change is pending once the switch has happened").toBeUndefined();
    expect(profilePlan(m)).toBe("pro");
    expect(db.invoices.map((i) => i.total)).toEqual([39900, 7900]);
    expect(events(m)).toEqual(["subscribed:>eliteplus", "downgraded:eliteplus>pro", "downgrade_completed:eliteplus>pro"]);
    expect(db.subscription_changes[0].status).toBe("applied");

    // The month after: still Pro, still billed $79, and the member can cancel or upgrade like anyone else.
    await goTo(START + 60 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "pro" });
    expect(db.invoices.map((i) => i.total)).toEqual([39900, 7900, 7900]);
    expect(await button(m, "eliteplus")).toMatchObject({ action: "upgrade" });
  });

  it("after the switch the member can cancel straight away", async () => {
    const { m, sub } = await scheduled();
    await goTo(START + 31 * DAY);
    const r = await call("billing-cancel", m, { subscription: sub });
    expect(stripeErrors()).toEqual([]);
    expect(r.status).toBe(200);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "pro", cancelAtPeriodEnd: true });
  });

  it("after the switch the member can upgrade again straight away", async () => {
    const { m } = await scheduled();
    await goTo(START + 31 * DAY);
    const p = await call("billing-change-plan", m, { mode: "preview", id: "elite" });
    expect(p.status).toBe(200);
    const c = await call("billing-change-plan", m, { mode: "confirm", id: "elite", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents });
    expect(stripeErrors()).toEqual([]);
    expect(c.status).toBe(200);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite" });
  });

  it("Undo before the date keeps Elite Plus and its price", async () => {
    const { m, sub } = await scheduled();
    expect((await call("billing-resume", m, { subscription: sub })).body).toMatchObject({ undid: "change" });
    await deliver();
    let s = await stateOf(m);
    expect(s.kind === "active" && s.change).toBeUndefined();
    await goTo(START + 30 * DAY + 60);
    s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "eliteplus" });
    expect(db.invoices.map((i) => i.total)).toEqual([39900, 39900]);
  });

  it("upgrading while a downgrade is pending replaces it", async () => {
    const { m } = await subscribe("elite");
    await call("billing-change-plan", m, { mode: "schedule", id: "pro" });
    await deliver();
    const p = await call("billing-change-plan", m, { mode: "preview", id: "eliteplus" });
    const c = await call("billing-change-plan", m, { mode: "confirm", id: "eliteplus", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents });
    expect(stripeErrors()).toEqual([]);
    expect(c.status).toBe(200);
    await deliver();
    const s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "eliteplus" });
    expect(s.kind === "active" && s.change).toBeUndefined();
    await goTo(stripeState.now + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "eliteplus" });
  });

  it("changing the pending downgrade to another plan works", async () => {
    const { m } = await scheduled();
    const r = await call("billing-change-plan", m, { mode: "schedule", id: "elite" });
    expect(stripeErrors()).toEqual([]);
    expect(r.status).toBe(200);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ plan: "eliteplus", change: { to_plan: "elite", status: "pending" } });
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite" });
  });
});

describe("cancel", () => {
  it("cancel keeps the plan to the end of the month, then drops to Basic", async () => {
    const { m, sub } = await subscribe("eliteplus");
    await goTo(START + 12 * DAY);
    expect((await call("billing-cancel", m, { subscription: sub, reason: "too-expensive" })).status).toBe(200);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "eliteplus", cancelAtPeriodEnd: true });
    expect(await button(m, "eliteplus")).toMatchObject({ action: "keep" });

    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "on_plan", plan: "free" });
    expect(db.invoices.map((i) => i.total)).toEqual([39900]);
    expect(events(m)).toEqual(["subscribed:>eliteplus", "cancelled:eliteplus>", "downgrade_completed:eliteplus>free"]);
  });

  it("cancel, keep, then cancel again the same day really cancels", async () => {
    const { m, sub } = await subscribe("eliteplus");
    await call("billing-cancel", m, { subscription: sub });
    await deliver();
    await goTo(START + 3600);
    await call("billing-resume", m, { subscription: sub });
    await deliver();
    await goTo(START + 7200);
    expect((await call("billing-cancel", m, { subscription: sub })).status).toBe(200);
    await deliver();
    expect(stripeState.subs.get(sub)!.cancel_at_period_end, "Stripe has the cancellation").toBe(true);
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "on_plan", plan: "free" });
    expect(db.invoices.map((i) => i.total), "not charged for a second month").toEqual([39900]);
  });

  it("Keep my plan undoes the cancellation", async () => {
    const { m, sub } = await subscribe("elite");
    await call("billing-cancel", m, { subscription: sub });
    await deliver();
    expect((await call("billing-resume", m, { subscription: sub })).body).toMatchObject({ undid: "cancel" });
    await deliver();
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite", cancelAtPeriodEnd: false });
  });

  it("step down from the cancel dialog: Elite Plus is offered Elite, and gets it at renewal", async () => {
    const { m, sub } = await subscribe("eliteplus");
    const r = await call("billing-cancel", m, { subscription: sub, stepDownTo: "elite", reason: "too-expensive" });
    expect(r.status).toBe(200);
    await deliver();
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite" });
    expect((await call("billing-cancel", m, { subscription: sub, stepDownTo: "custom-training" })).status).toBe(400);
    expect((await call("billing-cancel", m, { subscription: sub, stepDownTo: "eliteplus" })).status).toBe(400);
  });

  it("cancelling while a downgrade is pending cancels (the pricing card's Step down to Basic)", async () => {
    const { m, sub } = await subscribe("eliteplus");
    await call("billing-change-plan", m, { mode: "schedule", id: "pro" });
    await deliver();
    expect(await button(m, "free")).toMatchObject({ action: "stepdown" });
    const r = await call("billing-cancel", m, { subscription: sub });
    expect(stripeErrors()).toEqual([]);
    expect(r.status).toBe(200);
    await deliver();
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "on_plan", plan: "free" });
  });

  it("choosing a lower plan after cancelling switches instead of ending", async () => {
    const { m, sub } = await subscribe("eliteplus");
    await call("billing-cancel", m, { subscription: sub });
    await deliver();
    const r = await call("billing-change-plan", m, { mode: "schedule", id: "pro" });
    expect(r.status).toBe(200);
    await deliver();
    const s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "eliteplus", cancelAtPeriodEnd: false, change: { to_plan: "pro" } });
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "pro" });
  });

  it("someone else's subscription can't be cancelled or resumed", async () => {
    const { sub } = await subscribe("pro");
    const other = signUp();
    expect((await call("billing-cancel", other, { subscription: sub })).status).toBe(404);
    expect((await call("billing-resume", other, { subscription: sub })).status).toBe(404);
  });

  it("subscribing again after a plan ended, then a late event for the old one, keeps the new plan", async () => {
    const { m, sub } = await subscribe("pro");
    await call("billing-cancel", m, { subscription: sub });
    await deliver();
    await goTo(START + 30 * DAY + 60);
    const again = await call("billing-checkout", m, { kind: "plan", id: "elite" });
    expect(again.status).toBe(200);
    completeCheckout([...stripeState.sessions.keys()].pop()!);
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite" });
    // Stripe redelivers the old subscription's "deleted" event (it retries for up to three days).
    stripeState.events.push({ id: "evt_late", type: "customer.subscription.deleted", data: { object: { id: sub } } });
    await deliver();
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "elite" });
    expect(profilePlan(m)).toBe("elite");
  });
});

describe("daily reconcile", () => {
  const reconcile = () => call("billing-reconcile", null, {}, "reconcile-sim");

  it("reports nothing changed when nothing changed", async () => {
    await subscribe("pro");
    await subscribe("eliteplus");
    const r = await reconcile();
    expect(r.body).toMatchObject({ ok: true, checked: 2, changed: 0, errors: [] });
  });

  it("picks up a paid checkout whose webhook never arrived, and names the plan", async () => {
    const m = signUp();
    await call("billing-checkout", m, { kind: "plan", id: "eliteplus" });
    completeCheckout([...stripeState.sessions.keys()].pop()!);
    stripeState.events.length = 0; // every event lost
    const r = await reconcile();
    expect(r.body).toMatchObject({ ok: true, changed: 1, errors: [] });
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "eliteplus" });
    expect(events(m)).toEqual(["subscribed:>eliteplus"]);
  });

  it("finishes a scheduled downgrade whose events never arrived", async () => {
    const { m } = await subscribe("eliteplus");
    await call("billing-change-plan", m, { mode: "schedule", id: "pro" });
    await deliver();
    await goTo(START + 30 * DAY + 60);
    // replay with the events lost: reset our copy to what it was before the switch
    Object.assign(db.subscriptions[0], { plan: "eliteplus" });
    Object.assign(db.subscription_changes[0], { status: "pending" });
    db.plan_events = db.plan_events.filter((e) => e.event !== "downgrade_completed");
    const r = await reconcile();
    expect(r.body.errors).toEqual([]);
    const s = await stateOf(m);
    expect(s).toMatchObject({ kind: "active", plan: "pro" });
    expect(s.kind === "active" && s.change).toBeUndefined();
    expect(events(m).filter((e) => e.startsWith("downgrade_completed"))).toEqual(["downgrade_completed:eliteplus>pro"]);
  });

  it("is refused without the token", async () => {
    expect((await call("billing-reconcile", null, {}, "nope")).status).toBe(401);
  });
});

describe("Custom Training with Brandon (hidden plan with a signed waiver)", () => {
  it("can't be bought without the waiver ticked and signed", async () => {
    const m = signUp();
    expect((await call("billing-checkout", m, { kind: "plan", id: "custom-training" })).status).toBe(400);
    expect((await call("billing-checkout", m, { kind: "plan", id: "custom-training", agreements: waiver.agreements })).status).toBe(400);
    expect((await call("billing-checkout", m, { kind: "plan", id: "custom-training", agreements: { "custom-training-waiver": "old" }, agreementSignatures: waiver.agreementSignatures })).status).toBe(400);
    expect(db.agreement_acceptances).toHaveLength(0);
    expect(stripeState.sessions.size).toBe(0);
  });

  it("with the waiver: Checkout, the acceptance on record, $250 a month", async () => {
    const { m } = await subscribe("custom-training", waiver);
    expect(await stateOf(m)).toMatchObject({ kind: "active", plan: "custom-training" });
    expect(db.agreement_acceptances).toMatchObject([{ user_id: m.id, agreement_id: "custom-training-waiver", version: "2026-12-29", signed_name: "Test Member", plan: "custom-training" }]);
    expect(db.invoices[0].total).toBe(25000);
    expect([...stripeState.subs.values()][0].metadata.agreements).toBe("custom-training-waiver@2026-12-29");
  });

  it("Pro member upgrades into it with the waiver; Elite Plus member switches to it at renewal", async () => {
    const pro = (await subscribe("pro")).m;
    const p = await call("billing-change-plan", pro, { mode: "preview", id: "custom-training" });
    expect(p.status).toBe(200);
    expect((await call("billing-change-plan", pro, { mode: "confirm", id: "custom-training", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents })).status).toBe(400);
    expect((await call("billing-change-plan", pro, { mode: "confirm", id: "custom-training", termsVersion: "sim-terms", expectedChargeCents: p.body.charge_today_cents, ...waiver })).status).toBe(200);
    await deliver();
    expect(await stateOf(pro)).toMatchObject({ kind: "active", plan: "custom-training" });

    const top = (await subscribe("eliteplus")).m;
    expect((await call("billing-change-plan", top, { mode: "schedule", id: "custom-training" })).status).toBe(400);
    expect((await call("billing-change-plan", top, { mode: "schedule", id: "custom-training", ...waiver })).status).toBe(200);
    await deliver();
    await goTo(START + 30 * DAY + 60);
    expect(await stateOf(top)).toMatchObject({ kind: "active", plan: "custom-training" });
    expect(db.agreement_acceptances).toHaveLength(2);
  });
});

describe("what staff emails say about a member", () => {
  it("gives the member card: who, subscription, paid or not, renewal, last payment and its method, how long a member", async () => {
    const { memberFields, memberIdByEmail, howLong } = await import("../../supabase/functions/_shared/member.ts");
    const { m, sub } = await subscribe("eliteplus");
    db.invoices[0].payment_method = "Visa •••• 4242"; // what saveInvoice stores once Stripe names the card
    await goTo(START + 12 * DAY);
    expect(Object.fromEntries(await memberFields(m.id))).toEqual({
      Name: "Test Member",
      Email: m.email,
      Subscription: "Elite Plus ($399/month)",
      "Account status": "Paid and active",
      Renews: "Feb 3, 2027",
      "Last payment": "$399 on Jan 4, 2027 (paid)",
      "Payment method": "Visa •••• 4242",
      "Member since": "Jan 4, 2027 (12 days)",
    });
    expect(await memberIdByEmail(m.email.toUpperCase())).toBe(m.id);
    expect(await memberFields("no-such-user")).toEqual([]);
    expect(await memberFields(null)).toEqual([]);

    // A downgrade waiting, then a cancellation.
    await call("billing-change-plan", m, { mode: "schedule", id: "pro" });
    await deliver();
    expect(Object.fromEntries(await memberFields(m.id))["Change waiting"]).toBe("Switches to Pro on Feb 3, 2027");
    await call("billing-cancel", m, { subscription: sub });
    await deliver();
    const cancelling = Object.fromEntries(await memberFields(m.id));
    expect(cancelling["Account status"]).toBe("Paid, and cancelling (ends Feb 3, 2027)");
    expect(cancelling.Renews).toBeUndefined();

    // Free, no plan, and a paid plan picked but never paid for.
    const free = signUp();
    expect(Object.fromEntries(await memberFields(free.id))).toMatchObject({ Subscription: "None", "Account status": "No plan chosen yet" });
    Object.assign(db.profiles.find((p) => p.id === free.id)!, { plan: "free" });
    expect(Object.fromEntries(await memberFields(free.id))).toMatchObject({ Subscription: "Basic (Free)", "Account status": "Free plan, nothing to pay" });
    Object.assign(db.profiles.find((p) => p.id === free.id)!, { plan: "elite" });
    expect(Object.fromEntries(await memberFields(free.id))["Account status"]).toBe("Not paid: chose Elite but has no active subscription");
    Object.assign(db.subscriptions[0], { status: "past_due", cancel_at_period_end: false });
    expect(Object.fromEntries(await memberFields(m.id))["Account status"]).toBe("Not paid: payment past due");

    expect([howLong("2027-01-04T00:00:00Z", new Date("2027-01-04T09:00:00Z")), howLong("2027-01-03T00:00:00Z", new Date("2027-01-04T09:00:00Z")), howLong("2026-09-01T00:00:00Z", new Date("2027-01-04T00:00:00Z")), howLong("2024-06-01T00:00:00Z", new Date("2027-01-04T00:00:00Z"))]).toEqual(["today", "1 day", "4 months", "2 years"]);
  });
});

describe("staff test emails", () => {
  it("only confirmed staff addresses may send them", async () => {
    const member = signUp();
    expect((await call("email-test", member, {})).status).toBe(403);
    expect((await call("email-test", null, {})).status).toBe(401);

    const staff = signUp();
    const record = users.get(staff.token)!;
    Object.assign(record, { email: "someone@vftech.io" });
    expect((await call("email-test", staff, {})).status, "an unconfirmed address is not enough").toBe(403);
    Object.assign(record, { email_confirmed_at: "2027-01-01T00:00:00Z" });
    // No mail key in the simulation, so it gets as far as sending and says the emails did not go out.
    const res = await call("email-test", staff, {});
    expect(res.status).toBe(502);
    expect(res.body.error).toContain("RESEND_API_KEY");
    Object.assign(record, { email: "someone@vftech.io.evil.example" });
    expect((await call("email-test", staff, {})).status).toBe(403);
  });
});
