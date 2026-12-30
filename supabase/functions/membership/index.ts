// Membership: a signed-in member joins a zero-price plan (Free today), or a paid plan when online payment is off
// (test mode). Paid members normally arrive through Stripe Checkout (billing-checkout) and the webhook.
// Plans are validated against the catalog; no plan is named here.

import { ADMIN_EMAIL, branded, json, sendEmails, serveMember, serviceClient, SITE_NAME } from "../_shared/common.ts";
import { EMAILS, staffCopy } from "../_shared/email.ts";
import { memberFields } from "../_shared/member.ts";
import { findPlan } from "../_shared/catalog.ts";
import { liveSubscriptionFor, recordPlanEvent } from "../_shared/plans.ts";
import { billingEnabledFor } from "../_shared/stripe.ts";

serveMember("membership", async ({ req, user, body }) => {
  const target = findPlan(String(body.plan ?? ""));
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
  const sent = target.amount > 0 ? EMAILS.welcomePaid({ name, planId: target.id }) : EMAILS.welcomeFree({ name, planId: target.id });
  await sendEmails([
    { template: "user", email: { to: user.email!, toName: name, ...branded(sent) } },
    {
      template: "admin",
      email: {
        to: ADMIN_EMAIL,
        ...branded(
          staffCopy(sent, {
            subject: `New ${SITE_NAME} ${target.name} signup`,
            what: `New ${target.name} sign-up`,
            sections: [{ title: "Member", fields: [...(await memberFields(user.id).catch(() => [])), ...(previous ? [["Previous plan", previous] as [string, string]] : [])] }],
          }),
        ),
        replyTo: user.email,
      },
    },
  ]);

  return json(req, 200, { ok: true, plan: target.id });
});
