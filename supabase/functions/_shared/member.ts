// What the team needs to know about a member at a glance, as labelled lines for the top of a staff email
// (staffCopy in email.ts): who they are, how they sign in, their plan, when it renews, how long they've been here.
// Everything comes from our own tables and the sign-in record; nothing is asked of Stripe.

import { serviceClient } from "./common.ts";
import { findPlan, formatAmount, priceLabel } from "./catalog.ts";
import { LIVE_STATUSES } from "./stripe.ts";

export type Field = [label: string, value: string];

/** "Dec 29, 2026" in Pacific time (the business is in Washington). */
export const staffDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", year: "numeric" }) : "";
/** "Dec 29, 2026, 10:49 PM PT" */
export const staffDateTime = (date: Date = new Date()) =>
  `${date.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} PT`;

const SIGN_IN: Record<string, string> = { google: "Google", email: "Email and password" };

/** How the member signs in ("Google", "Email and password", or both), or "" when it can't be read. */
async function signInMethod(userId: string): Promise<string> {
  try {
    const { data } = await serviceClient().auth.admin.getUserById(userId);
    const meta = (data?.user?.app_metadata ?? {}) as { provider?: string; providers?: string[] };
    const providers = meta.providers?.length ? meta.providers : meta.provider ? [meta.provider] : [];
    return providers.map((p) => SIGN_IN[p] ?? p).join(" and ");
  } catch {
    return "";
  }
}

/** "today", "12 days", "3 months", "2 years": how long since `iso`. */
export function howLong(iso: string, now: Date = new Date()): string {
  const days = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000));
  if (days === 0) return "today";
  if (days < 60) return `${days} day${days === 1 ? "" : "s"}`;
  if (days < 730) return `${Math.floor(days / 30)} months`;
  return `${Math.floor(days / 365)} years`;
}

/**
 * The member card for staff emails: who they are, how they sign in, their subscription level and price, whether the
 * account is paid, when it renews or ends, any change waiting, the last payment and the payment method it used, and
 * how long they've been a member. Lines with nothing to say are left out. An unknown id gives an empty list.
 * The payment lines come from the newest invoice we have saved, so in the first seconds after a checkout they can
 * still be missing.
 */
export async function memberFields(userId: string | null | undefined): Promise<Field[]> {
  if (!userId) return [];
  const db = serviceClient();
  const { data: profile } = await db.from("profiles").select("email, full_name, plan, created_at").eq("id", userId).maybeSingle();
  if (!profile) return [];
  const { data: subs } = await db
    .from("subscriptions")
    .select("id, plan, status, current_period_end, cancel_at_period_end")
    .eq("user_id", userId)
    .in("status", LIVE_STATUSES)
    .order("created_at", { ascending: false })
    .limit(1);
  const sub = subs?.[0];
  const { data: invoices } = await db.from("invoices").select("total, currency, status, payment_method, paid_at, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1);
  const invoice = invoices?.[0];
  const { data: change } = sub ? await db.from("subscription_changes").select("to_plan, effective_at, status").eq("subscription_id", sub.id).eq("status", "pending").maybeSingle() : { data: null };
  const chosen = findPlan(profile.plan as string | null);
  const plan = findPlan(sub?.plan as string | undefined) ?? chosen;
  const signIn = await signInMethod(userId);
  const periodEnd = staffDate(sub?.current_period_end as string | undefined);

  let status: string;
  if (sub?.status === "active" || sub?.status === "trialing") status = sub.cancel_at_period_end ? `Paid, and cancelling${periodEnd ? ` (ends ${periodEnd})` : ""}` : "Paid and active";
  else if (sub) status = `Not paid: payment ${String(sub.status).replace(/_/g, " ")}`;
  else if (chosen && chosen.amount > 0) status = `Not paid: chose ${chosen.name} but has no active subscription`;
  else if (chosen) status = "Free plan, nothing to pay";
  else status = "No plan chosen yet";

  const fields: Field[] = [];
  if (profile.full_name) fields.push(["Name", profile.full_name as string]);
  if (profile.email) fields.push(["Email", profile.email as string]);
  if (signIn) fields.push(["Sign-in", signIn]);
  fields.push(["Subscription", plan ? `${plan.name} (${priceLabel(plan)})` : "None"]);
  fields.push(["Account status", status]);
  if (sub && periodEnd && !sub.cancel_at_period_end) fields.push(["Renews", periodEnd]);
  if (change && change.to_plan !== sub?.plan) fields.push(["Change waiting", `Switches to ${findPlan(change.to_plan as string)?.name ?? change.to_plan} on ${staffDate(change.effective_at as string)}`]);
  if (invoice) {
    const when = staffDate((invoice.paid_at as string | null) ?? (invoice.created_at as string));
    fields.push(["Last payment", `${formatAmount(invoice.total as number, (invoice.currency as string) ?? undefined)} on ${when} (${invoice.status})`]);
    if (invoice.payment_method) fields.push(["Payment method", invoice.payment_method as string]);
  }
  if (profile.created_at) fields.push(["Member since", `${staffDate(profile.created_at as string)} (${howLong(profile.created_at as string)})`]);
  return fields;
}

/** The member whose account has this email address, if any (for a contact message sent while signed out). */
export async function memberIdByEmail(email: string): Promise<string | null> {
  const { data } = await serviceClient().from("profiles").select("id").eq("email", email.trim().toLowerCase()).limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}
