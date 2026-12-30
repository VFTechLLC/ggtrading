// POST {mode: "preview" | "confirm" | "schedule", id, expectedChargeCents?, termsVersion?, agreements?}
// agreements is {agreementId: version} when the target plan needs an extra agreement (a waiver); confirm and schedule
// both check and save it. agreementSignatures is {agreementId: typed full name} for an agreement signed with a typed name.
// Changing a paid member's plan. "Higher" means a larger `amount` in the catalog; ids are never compared.
//
//  Upgrade (target costs more): the billing cycle restarts today. Stripe credits the unused part of the current
//  plan and charges a full month of the new one, so today's charge is the difference (owner's example:
//  $100.00 − $49.50 = $50.50), or less when upgrading mid-month.
//    preview  → the math for the dialog, nothing changes
//    confirm  → re-check the math (409 if it moved by more than a cent), then apply it
//  Downgrade (target is a cheaper paid plan): keep the current plan until the paid period ends, then switch.
//    schedule → Stripe subscription schedule, recorded in subscription_changes
//  Moving to a free plan is a cancellation with stepDownTo: see billing-cancel.

import { json, preflight, requestUser } from "../_shared/common.ts";
import { CATALOG_VERSION, findPlan, formatAmount, rank } from "../_shared/catalog.ts";
import { HttpError, saveSubscription, type StripeObject, stripe } from "../_shared/stripe.ts";
import { releaseSchedule } from "../_shared/plans.ts";
import { agreementsLabel, liveSubscriptionFor, planOf, priceIdFor, recordAgreements, recordPlanEvent, requireAgreements, scheduleDowngrade } from "../_shared/plans.ts";

interface Preview {
  from_plan: string;
  to_plan: string;
  from_name: string;
  to_name: string;
  new_month_cents: number;
  credit_cents: number;
  charge_today_cents: number;
  tax_cents: number;
  next_charge_at: string | null;
  effective_at: string;
}

async function previewUpgrade(subId: string, customer: string, itemId: string, toPlan: string): Promise<Preview> {
  const target = findPlan(toPlan)!;
  const priceId = await priceIdFor(target);
  // create_preview takes the change under subscription_details (the top-level subscription_items /
  // subscription_billing_cycle_anchor names belonged to the removed "upcoming invoice" call and are refused).
  const inv = await stripe("POST", "invoices/create_preview", {
    customer,
    subscription: subId,
    subscription_details: {
      items: [{ id: itemId, price: priceId, quantity: 1 }],
      proration_behavior: "always_invoice",
      billing_cycle_anchor: "now",
    },
  });
  const lines: StripeObject[] = inv.lines?.data ?? [];
  // From API 2025-03-31.basil the proration flag is under parent.subscription_item_details; older versions had it on the line.
  const isProration = (l: StripeObject) => Boolean(l.parent?.subscription_item_details?.proration ?? l.proration);
  const credit = lines
    .filter((l) => isProration(l) && (l.amount ?? 0) < 0)
    .reduce((sum, l) => sum + -(l.amount as number), 0);
  const tax = (inv.total_taxes ?? []).reduce((sum: number, t: StripeObject) => sum + (t.amount ?? 0), 0);
  const nextLine = lines.find((l) => l.period?.end && (l.amount ?? 0) > 0 && !isProration(l));
  const nextEnd = nextLine?.period?.end ?? lines[0]?.period?.end;
  return {
    from_plan: "", // filled by the caller
    to_plan: target.id,
    from_name: "",
    to_name: target.name,
    new_month_cents: target.amount,
    credit_cents: credit,
    charge_today_cents: Math.max(0, inv.subtotal ?? 0),
    tax_cents: tax,
    next_charge_at: nextEnd ? new Date(nextEnd * 1000).toISOString() : null,
    effective_at: new Date().toISOString(),
  };
}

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
    const mode = String(body.mode ?? "");
    if (!["preview", "confirm", "schedule"].includes(mode)) return json(req, 400, { error: "Unknown mode." });
    const target = findPlan(String(body.id ?? ""));
    if (!target) return json(req, 400, { error: "Unknown plan." });
    if (target.amount === 0) return json(req, 400, { error: "Use cancel to move to a free plan." });

    const row = await liveSubscriptionFor(user.id);
    if (!row) return json(req, 404, { error: "You don't have a paid plan to change." });
    if (row.status === "past_due" || row.status === "unpaid" || row.status === "incomplete") {
      return json(req, 402, { error: "Your last payment didn't go through. Update your payment method first." });
    }
    const current = findPlan(row.plan);
    if (row.plan === target.id) return json(req, 200, { ok: true, noop: true });
    if (!current) return json(req, 409, { error: "Your current plan is no longer offered. Please contact us." });

    const upgrade = rank(target.id) > rank(current.id);

    if (mode === "schedule") {
      if (upgrade) return json(req, 400, { error: "Use upgrade for a higher plan." });
      await recordAgreements(user.id, target, requireAgreements(target, body.agreements, body.agreementSignatures), "change-plan");
      const effectiveAt = await scheduleDowngrade(row, target, "member");
      return json(req, 200, { ok: true, effective_at: effectiveAt });
    }

    if (!upgrade) return json(req, 409, { error: `To move to ${target.name}, it switches on your renewal date. Use Switch.` });

    const sub = await stripe("GET", `subscriptions/${row.id}`);
    const itemId = sub.items?.data?.[0]?.id as string;
    const p = await previewUpgrade(row.id, sub.customer as string, itemId, target.id);
    p.from_plan = row.plan;
    p.from_name = current.name;

    if (mode === "preview") return json(req, 200, p);

    // confirm
    const termsVersion = typeof body.termsVersion === "string" ? body.termsVersion : "";
    if (!termsVersion) return json(req, 400, { error: "Please agree to the Terms of Service for the new plan first." });
    const accepted = requireAgreements(target, body.agreements, body.agreementSignatures);
    const expected = Number(body.expectedChargeCents);
    if (!Number.isFinite(expected)) return json(req, 400, { error: "Please review the amount first." });
    if (Math.abs(p.charge_today_cents - expected) > 1) {
      return json(req, 409, { error: "The amount changed. Please review again.", preview: p });
    }

    if (accepted.length) await recordAgreements(user.id, target, accepted, "change-plan");

    // A scheduled downgrade is replaced by the upgrade (edge case: schedule, then upgrade).
    if (sub.schedule) await releaseSchedule(user.id, sub.schedule as string, "upgrade");
    const priceId = await priceIdFor(target);

    let updated: StripeObject;
    try {
      updated = await stripe("POST", `subscriptions/${row.id}`, {
        items: [{ id: itemId, price: priceId, quantity: 1 }],
        proration_behavior: "always_invoice",
        billing_cycle_anchor: "now",
        payment_behavior: "error_if_incomplete",
        cancel_at_period_end: "false",
        // An empty value clears a waiver label left by an earlier plan.
        metadata: { plan: target.id, catalog_version: CATALOG_VERSION, agreements: agreementsLabel(accepted) },
        // Guards a double submit only (10-second window). Stripe replays the first answer for a repeated key for a
        // day, a declined card included, so a key without a time in it made every retry "declined" again.
      }, `gg-up-${row.id}-${target.id}-${expected}-${Math.floor(Date.now() / 10000)}`);
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      if (code === "card_declined" || code === "invoice_payment_intent_requires_action" || code === "authentication_required" || code.includes("payment")) {
        throw new HttpError(402, `Your card was declined. Nothing changed. Try another card under Update payment method.`);
      }
      throw err;
    }
    // Save the new plan right away; the webhook does the same again from the event.
    await saveSubscription(updated);
    await recordPlanEvent({
      userId: user.id,
      subscriptionId: row.id,
      event: "upgraded",
      fromPlan: row.plan,
      toPlan: target.id,
      reason: `terms:${termsVersion}`,
      source: "member",
      amountCents: p.charge_today_cents,
      effectiveAt: p.effective_at,
      catalogVersion: CATALOG_VERSION,
    });
    return json(req, 200, {
      ok: true,
      from_plan: row.plan,
      to_plan: target.id,
      charged_cents: p.charge_today_cents,
      next_charge_at: p.next_charge_at,
      message: `You're on ${target.name} (${formatAmount(p.charge_today_cents)} charged today).`,
    });
  } catch (err) {
    if (err instanceof HttpError) return json(req, err.status, { error: err.message });
    console.error("billing-change-plan failed:", err);
    return json(req, 500, { error: "Something went wrong. Please try again." });
  }
});
