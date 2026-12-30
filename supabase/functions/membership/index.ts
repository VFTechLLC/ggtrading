// Membership: a signed-in member joins a zero-price plan (Free today), or a paid plan when online payment is off
// (test mode). Paid members normally arrive through Stripe Checkout (billing-checkout) and the webhook.
// Plans are validated against the catalog; no plan is named here.

import { ADMIN_EMAIL, json, preflight, requestUser, sendEmails, serviceClient, SITE_NAME } from "../_shared/common.ts";
import { findPlan } from "../_shared/catalog.ts";
import { liveSubscriptionFor, recordPlanEvent } from "../_shared/plans.ts";
import { billingEnabledFor } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, 405, { error: "Use POST" });

  const user = await requestUser(req);
  if (!user) return json(req, 401, { error: "Please sign in first." });

  let planId = "";
  try {
    planId = String((await req.json()).plan ?? "");
  } catch {
    // handled below
  }
  const target = findPlan(planId);
  if (!target) return json(req, 400, { error: "Unknown plan." });
  // Once online payment is on for this member, a paid plan comes only from Checkout and the webhook. Without this
  // anyone signed in could save a paid plan on their profile (and get its welcome email) without paying.
  if (target.amount > 0 && billingEnabledFor(user.email)) return json(req, 400, { error: `${target.name} needs payment. Choose it on the pricing page.` });
  // A paid member can't replace their subscription by picking Free; they cancel (or step down) first.
  const live = await liveSubscriptionFor(user.id);
  if (live && target.amount === 0) {
    return json(req, 409, { error: "You have a paid plan. Cancel it on your account page to move to Free at the end of the month." });
  }

  const db = serviceClient();
  const { data: profile } = await db.from("profiles").select("plan, full_name").eq("id", user.id).maybeSingle();
  if (profile?.plan === target.id) return json(req, 200, { ok: true, plan: target.id, alreadyMember: true });

  const { error } = await db
    .from("profiles")
    .upsert({ id: user.id, email: user.email, plan: target.id, plan_selected_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) {
    console.error("Saving plan failed:", error.message);
    return json(req, 500, { error: "Something went wrong. Please try again." });
  }
  await recordPlanEvent({
    userId: user.id,
    event: "subscribed",
    fromPlan: profile?.plan ?? null,
    toPlan: target.id,
    source: "member",
    ref: `membership:${user.id}:${Date.now()}`,
  });

  const name = profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "";
  const previous = findPlan(profile?.plan)?.name;
  await sendEmails([
    {
      template: "user",
      email: {
        to: user.email!,
        toName: name,
        subject: `Welcome to ${SITE_NAME} ${target.name}`,
        message:
          `Hi${name ? ` ${name}` : ""},\n\nThanks for joining ${SITE_NAME}! You're on the ${target.name} plan. ` +
          `You can upgrade any time from your account page: https://ggtrading.io/account`,
      },
    },
    {
      template: "admin",
      email: {
        to: ADMIN_EMAIL,
        subject: `New ${SITE_NAME} ${target.name} signup`,
        message: `${name || "A new member"} <${user.email}> joined the ${target.name} plan` + (previous ? ` (was ${previous}).` : "."),
        replyTo: user.email,
      },
    },
  ]);

  return json(req, 200, { ok: true, plan: target.id });
});
