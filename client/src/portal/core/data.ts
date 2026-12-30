/* PortalData over Supabase (the GG Trading backend today). This is the only portal file that knows about Supabase.
   A CRM or another backend later: write another PortalData and pass it in the PortalConfig. */

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { PortalError, type AuthEvent, type PortalData, type PortalFunction, type PortalSession, type PortalUser, type Profile, type Subscription, type PlanChange, type Invoice } from "../config/types";

export const LIVE_STATUSES = ["active", "trialing", "past_due", "unpaid", "incomplete"];

const toUser = (u: User | null | undefined): PortalUser | null =>
  u ? { id: u.id, email: u.email ?? null, metadata: (u.user_metadata ?? {}) as Record<string, unknown> } : null;
const toSession = (u: User | null | undefined): PortalSession | null => (toUser(u) ? { user: toUser(u)! } : null);

export function supabasePortalData(
  supabase: SupabaseClient,
  functionNames: Record<PortalFunction, string>,
): PortalData {
  return {
    async getSession() {
      const { data } = await supabase.auth.getSession();
      return toSession(data.session?.user);
    },

    onAuthChange(cb) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => cb(event as AuthEvent, toSession(session?.user)));
      return () => data.subscription.unsubscribe();
    },

    async profile(userId) {
      const { data } = await supabase.from("profiles").select("plan, terms_version, full_name, email, created_at").eq("id", userId).maybeSingle();
      return (data as Profile | null) ?? null;
    },

    async updateName(userId, name) {
      // The sign-in record is what the site shows; it also tells every open tab (USER_UPDATED).
      const { error } = await supabase.auth.updateUser({ data: { full_name: name } });
      if (error) throw new PortalError("Couldn't save your name. Please try again.", 400);
      // Keep the profile row in step for emails and support. Needs the full_name grant (migration 20261229000000);
      // until that is run this write is refused and the name above still shows.
      await supabase.from("profiles").update({ full_name: name }).eq("id", userId);
    },

    async saveTerms(userId, version, signedName) {
      const accepted = { terms_version: version, terms_accepted_at: new Date().toISOString() };
      if (signedName) {
        // Needs the terms_signed_name column and grant (migration 20261230000000). Until that is run this write is
        // refused, and the version and time are still saved by the write below.
        const { error } = await supabase.from("profiles").update({ ...accepted, terms_signed_name: signedName }).eq("id", userId);
        if (!error) return;
      }
      await supabase.from("profiles").update(accepted).eq("id", userId);
    },

    async liveSubscriptions(userId) {
      const { data } = await supabase
        .from("subscriptions")
        .select("id, user_id, plan, price_lookup_key, status, current_period_end, cancel_at_period_end")
        .eq("user_id", userId)
        .in("status", LIVE_STATUSES)
        .order("created_at", { ascending: false });
      return (data as Subscription[] | null) ?? [];
    },

    async pendingChange(subscriptionId) {
      const { data } = await supabase
        .from("subscription_changes")
        .select("subscription_id, from_plan, to_plan, effective_at, status")
        .eq("subscription_id", subscriptionId)
        .maybeSingle();
      return (data as PlanChange | null) ?? null;
    },

    async invoices(userId) {
      const { data } = await supabase
        .from("invoices")
        .select("id, number, description, status, currency, subtotal, tax, total, payment_method, hosted_invoice_url, invoice_pdf, created_at")
        .eq("user_id", userId)
        .neq("status", "draft")
        .order("created_at", { ascending: false });
      return (data as Invoice[] | null) ?? [];
    },

    async call(fn, body) {
      const name = functionNames[fn];
      const { data, error } = await supabase.functions.invoke(name, { body });
      if (error) {
        let message = "Something went wrong. Please try again.";
        let parsed: Record<string, unknown> = {};
        const response = (error as { context?: Response }).context;
        const status = response?.status ?? 500;
        if (response && typeof response.json === "function") {
          try {
            parsed = await response.json();
            message = (parsed.error as string) ?? message;
          } catch {
            // keep the generic message
          }
        }
        throw new PortalError(message, status, parsed);
      }
      return data;
    },

    async signOut() {
      await supabase.auth.signOut();
    },

    auth: {
      async signIn({ email, password, captcha }) {
        const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captcha } });
        if (error) throw new PortalError(error.message, error.status ?? 400, { code: error.code });
      },
      async signUp({ email, password, captcha, termsVersion, termsSignedName, pendingPlan, redirectTo }) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo, captchaToken: captcha, data: { terms_version: termsVersion, ...(termsSignedName ? { terms_signed_name: termsSignedName } : {}), ...(pendingPlan ? { pending_plan: pendingPlan } : {}) } },
        });
        if (error) throw new PortalError(error.message, error.status ?? 400, { code: error.code });
        // An email that already has an account: Supabase answers "ok" but sends nothing (so outsiders can't probe
        // emails). It shows up as a user with no identities.
        const emailExists = !!data.user && (data.user.identities?.length ?? 1) === 0;
        return { needsConfirmation: !emailExists && !data.session, emailExists };
      },
      async signInWithGoogle(redirectTo) {
        const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
        if (error) throw new PortalError(error.message, 400);
      },
      async resetPassword({ email, redirectTo, captcha }) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo, captchaToken: captcha });
        if (error) throw new PortalError(error.message, error.status ?? 400);
      },
      async resendConfirmation(email) {
        const { error } = await supabase.auth.resend({ type: "signup", email });
        if (error) throw new PortalError(error.message, error.status ?? 400);
      },
      async setPendingPlan(plan) {
        await supabase.auth.updateUser({ data: { pending_plan: plan } });
      },
    },
  };
}
