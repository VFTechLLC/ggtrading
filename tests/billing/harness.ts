/* Runs the real Edge Functions (supabase/functions/*) in Node against the in-memory Supabase and Stripe doubles,
   and reads the member's state through the real client resolver (loadPlanState / planButtonFor), so a flow is
   exercised the way the site would: call the function, let "Stripe" send its events to the webhook, look at what
   the account page would show. No network, no money. */

import { vi } from "vitest";
import { createHmac } from "node:crypto";
import { loadPlanState, planButtonFor, type PlanState } from "@/portal/core/planState";
import type { PortalData } from "@/portal/config/types";
import { db, resetDb, users } from "./fakeSupabase";
import { advanceTo, completeCheckout, resetStripe, stripeFetch, stripeState } from "./fakeStripe";

export { db, stripeState, completeCheckout, users };
export const DAY = 24 * 3600;
export const START = Math.floor(Date.UTC(2027, 0, 4, 17, 0, 0) / 1000);
const LIVE = ["active", "trialing", "past_due", "unpaid", "incomplete"];

const env: Record<string, string> = {
  SUPABASE_URL: "http://sim.invalid", SUPABASE_SERVICE_ROLE_KEY: "service-role-sim", STRIPE_SECRET_KEY: "sk_live_sim",
  STRIPE_WEBHOOK_SECRET: "whsec_sim", RECONCILE_TOKEN: "reconcile-sim",
};
type Handler = (req: Request) => Promise<Response> | Response;
const handlers: Record<string, Handler> = {};
let capturing = "";
(globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] }, serve: (h: Handler) => void (handlers[capturing] = h) };
globalThis.fetch = (async (input: URL | string | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.host === "api.stripe.com") return stripeFetch(url, init);
  throw new Error(`simulation: unexpected network call to ${url.host}`);
}) as typeof fetch;

let booted = false;
export async function boot() {
  if (booted) return;
  const load: [string, () => Promise<unknown>][] = [
    ["billing-checkout", () => import("../../supabase/functions/billing-checkout/index.ts")],
    ["billing-change-plan", () => import("../../supabase/functions/billing-change-plan/index.ts")],
    ["billing-cancel", () => import("../../supabase/functions/billing-cancel/index.ts")],
    ["billing-resume", () => import("../../supabase/functions/billing-resume/index.ts")],
    ["billing-reconcile", () => import("../../supabase/functions/billing-reconcile/index.ts")],
    ["billing-portal", () => import("../../supabase/functions/billing-portal/index.ts")],
    ["membership", () => import("../../supabase/functions/membership/index.ts")],
    ["stripe-webhook", () => import("../../supabase/functions/stripe-webhook/index.ts")],
    ["email-test", () => import("../../supabase/functions/email-test/index.ts")],
  ];
  for (const [name, imp] of load) {
    capturing = name;
    await imp();
  }
  booted = true;
}

export function reset() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START * 1000);
  resetDb();
  resetStripe(START);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
}

export interface Member { id: string; token: string; email: string }
let n = 0;
/** A signed-up member who ticked the Terms box (what the sign-up dialog and the profile trigger leave behind). */
export function signUp(name = "Test Member"): Member {
  const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const m = { id, token: `jwt-${id}`, email: `member${n}@example.com` };
  users.set(m.token, { id, email: m.email, user_metadata: { full_name: name } });
  db.profiles.push({ id, email: m.email, full_name: name, plan: null, terms_version: "sim-terms", created_at: new Date().toISOString() });
  return m;
}

export async function call(fn: string, member: Member | null, body: Record<string, unknown>, bearer?: string) {
  const res = await handlers[fn](new Request(`http://sim.invalid/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ggtrading.io", Authorization: `Bearer ${bearer ?? member?.token ?? ""}` },
    body: JSON.stringify(body),
  }));
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

/** Sends every event the Stripe double has queued to the webhook, signed. `order` lets a test deliver them reversed or twice. */
export async function deliver(order: (events: Record<string, any>[]) => Record<string, any>[] = (e) => e) {
  const statuses: number[] = [];
  while (stripeState.events.length) {
    const batch = order(stripeState.events.splice(0));
    for (const event of batch) {
      const payload = JSON.stringify(event);
      const t = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${payload}`).digest("hex");
      const res = await handlers["stripe-webhook"](new Request("http://sim.invalid/functions/v1/stripe-webhook", {
        method: "POST", headers: { "Stripe-Signature": `t=${t},v1=${sig}`, "Content-Length": String(payload.length) }, body: payload,
      }));
      statuses.push(res.status);
    }
  }
  return statuses;
}

/** Moves the clock (ours and Stripe's) and delivers whatever Stripe did in the meantime. */
export async function goTo(t: number) {
  vi.setSystemTime(t * 1000);
  advanceTo(t);
  return deliver();
}

/** What the site reads: the same queries as client/src/portal/core/data.ts, over the in-memory tables. */
const portalData = {
  liveSubscriptions: async (userId: string) =>
    db.subscriptions.filter((s) => s.user_id === userId && LIVE.includes(s.status as string)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
  profile: async (userId: string) => db.profiles.find((p) => p.id === userId) ?? null,
  pendingChange: async (subscriptionId: string) => db.subscription_changes.find((c) => c.subscription_id === subscriptionId) ?? null,
} as unknown as PortalData;

export const stateOf = (m: Member): Promise<PlanState> => loadPlanState(portalData, m.id, { hasIntent: false });
export const button = async (m: Member, planId: string) => planButtonFor(await stateOf(m), planId);
export const events = (m: Member) => db.plan_events.filter((e) => e.user_id === m.id).map((e) => `${e.event}:${e.from_plan ?? ""}>${e.to_plan ?? ""}`);
export const profilePlan = (m: Member) => db.profiles.find((p) => p.id === m.id)?.plan;
export const stripeErrors = () => stripeState.calls.filter((c) => c.status >= 400).map((c) => `${c.method} ${c.path} → ${c.error}`);

/** Sign up, pay for `plan` on Checkout, let the webhook run. Returns the member and the subscription id. */
export async function subscribe(plan: string, extra: Record<string, unknown> = {}) {
  const m = signUp();
  const res = await call("billing-checkout", m, { kind: "plan", id: plan, returnTo: "/account", ...extra });
  if (res.status !== 200 || !res.body.url) throw new Error(`checkout for ${plan} failed: ${res.status} ${JSON.stringify(res.body)}`);
  const session = [...stripeState.sessions.keys()].pop()!;
  const sub = completeCheckout(session);
  await deliver();
  return { m, sub };
}
