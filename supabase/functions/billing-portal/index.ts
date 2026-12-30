// POST {returnUrl} from a signed-in member → {url} of Stripe's Customer Portal (update card, see invoices, resume).
import { json, serveMember, serviceClient, siteOrigin } from "../_shared/common.ts";
import { stripe } from "../_shared/stripe.ts";

serveMember("billing-portal", async ({ req, user, body }) => {
  const { data: row } = await serviceClient().from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!row?.stripe_customer_id) return json(req, 404, { error: "There's no billing account yet. Choose a paid plan first." });

  // Only send people back to our own site.
  const origin = siteOrigin(req);
  let returnUrl = `${origin}/account`;
  try {
    const asked = new URL(String(body.returnUrl ?? ""));
    if (asked.origin === origin) returnUrl = asked.toString();
  } catch {
    // keep the default
  }

  const session = await stripe("POST", "billing_portal/sessions", { customer: row.stripe_customer_id, return_url: returnUrl });
  return json(req, 200, { url: session.url });
});
