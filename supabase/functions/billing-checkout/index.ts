// POST {kind: "plan" | "item", id, returnTo?, agreements?} from a signed-in member → {url} of a Stripe Checkout page.
// agreements is {agreementId: version} for a plan that needs an extra agreement (a waiver); it is checked and saved here.
// agreementSignatures is {agreementId: typed full name} for an agreement signed with a typed name; saved with it.
// Plans: a recurring subscription. Items: a one-time payment (workshop, recording, session).
// The old body {plan} is still accepted while an older site build is live.
// Returns {enabled: false} when online payment isn't on for this member yet (no key, or a test key and the member
// isn't in BILLING_TEST_EMAILS); the site then keeps the old flow and just saves the plan.
// Every id is validated against the catalog copy; no plan or item is named in this file.

import { json, preflight, requestUser, serviceClient, siteOrigin } from "../_shared/common.ts";
import { CATALOG_VERSION, findItem, findPlan, type Item, type Plan } from "../_shared/catalog.ts";
import { billingEnabledFor, HttpError, shortHash, stripe, stripeCustomerFor } from "../_shared/stripe.ts";
import { agreementsLabel, liveSubscriptionFor, recordAgreements, requireAgreements } from "../_shared/plans.ts";

/** Adds ?key=value before any #hash: "/#pricing" -> "/?billing=success#pricing". */
function withParam(path: string, key: string, value: string) {
  const [beforeHash, hash] = path.split("#", 2);
  const [pathname, search = ""] = beforeHash.split("?", 2);
  const params = new URLSearchParams(search);
  params.set(key, value);
  return `${pathname}?${params}${hash !== undefined ? `#${hash}` : ""}`;
}

/** Only same-origin paths ("/account", "/#pricing"); anything else falls back to /account. */
function safePath(raw: unknown): string {
  const p = typeof raw === "string" ? raw : "";
  if (!p.startsWith("/") || p.startsWith("//") || p.includes("\\") || p.length > 500) return "/account";
  return p;
}

function hourKey() {
  return new Date().toISOString().slice(0, 13).replace(/[-T:]/g, "");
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
    const kind = body.kind === "item" ? "item" : "plan";
    const id = String((kind === "plan" && body.plan !== undefined ? body.plan : body.id) ?? "");
    const returnTo = safePath(body.returnTo);
    const target: Plan | Item | undefined = kind === "item" ? findItem(id) : findPlan(id);
    if (!target) return json(req, 400, { error: kind === "item" ? "Unknown product." : "Choose a plan." });
    if (kind === "plan" && (target as Plan).amount === 0) return json(req, 400, { error: "This plan is free. You can join it without payment." });
    if (!target.lookup_key) return json(req, 503, { error: "This isn't available for online payment yet. Please contact us." });

    // A plan with a waiver: every one must be ticked, at its current version, before anything else happens.
    const accepted = kind === "plan" ? requireAgreements(target as Plan, body.agreements, body.agreementSignatures) : [];

    if (!billingEnabledFor(user.email)) {
      if (accepted.length) await recordAgreements(user.id, target as Plan, accepted, "checkout");
      return json(req, 200, { enabled: false });
    }

    const db = serviceClient();
    const { data: profile } = await db.from("profiles").select("terms_version").eq("id", user.id).maybeSingle();
    if (!profile?.terms_version) return json(req, 400, { error: "Please accept the Terms of Service first (log out and back in to see the box)." });

    if (kind === "plan") {
      const current = await liveSubscriptionFor(user.id);
      if (current) return json(req, 409, { error: "You already have a plan. Open your account to change or cancel it." });
    }
    if (accepted.length) await recordAgreements(user.id, target as Plan, accepted, "checkout");

    const prices = await stripe("GET", "prices", { lookup_keys: [target.lookup_key], active: "true", limit: 1 });
    const price = prices.data?.[0];
    if (!price) throw new HttpError(503, "This isn't available for online payment yet. Please contact us.");

    const customer = await stripeCustomerFor(user);
    const origin = siteOrigin(req);
    const metadata: Record<string, string> = kind === "plan"
      ? {
          gg_user_id: user.id,
          plan: target.id,
          terms_version: profile.terms_version,
          catalog_version: CATALOG_VERSION,
          ...(accepted.length ? { agreements: agreementsLabel(accepted) } : {}),
        }
      : { gg_user_id: user.id, item: target.id, catalog_version: CATALOG_VERSION };
    // Payment methods and sales tax are Stripe's (Managed Payments): set methods in the Stripe dashboard.
    const common = {
      customer,
      client_reference_id: user.id,
      line_items: [{ price: price.id, quantity: 1 }],
      success_url: `${origin}${withParam(returnTo, "billing", "success")}`,
      cancel_url: `${origin}${withParam(returnTo, "billing", "cancelled")}`,
      billing_address_collection: "required",
      customer_update: { address: "auto", name: "auto" },
      metadata,
      allow_promotion_codes: "false",
    };
    // The key includes a fingerprint of the request: Stripe refuses a repeated key whose parameters differ, which is
    // what happened when a member backed out of Checkout and started again from another page (another return address).
    const fingerprint = await shortHash(common);
    const session = kind === "plan"
      ? await stripe("POST", "checkout/sessions", { ...common, mode: "subscription", subscription_data: { metadata } },
          `gg-checkout-${user.id}-${target.id}-${hourKey()}-${fingerprint}`)
      : await stripe("POST", "checkout/sessions", {
          ...common,
          mode: "payment",
          // The invoice is the receipt and lands in the member's payment history through the webhook.
          invoice_creation: { enabled: "true", invoice_data: { metadata, description: (target as Item).description } },
        }, `gg-checkout-${user.id}-item-${target.id}-${hourKey()}-${fingerprint}`);
    return json(req, 200, { enabled: true, url: session.url });
  } catch (err) {
    if (err instanceof HttpError) return json(req, err.status, { error: err.message });
    console.error("billing-checkout failed:", err);
    return json(req, 500, { error: "Something went wrong. Please try again." });
  }
});
