/* The portal's brain (spec §4–§10). One provider per site owns:
   - who is signed in and the member's PlanState (from PortalData, so the backend can be swapped)
   - the plan picked before sign-in ("intent") and finishing that purchase after sign-up or sign-in (resume)
   - the Checkout return (?billing=success|cancelled): toast, polling for the webhook, then the account page
   - which dialog is open (sign-in, upgrade, downgrade, cancel)
   Components read it with useAuth() / usePortal(); the site's own header and pricing grid stay site code. */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { agreementsFor } from "@shared/catalog";
import type { PortalConfig, PortalUser } from "./config/types";
import { PortalError } from "./config/types";
import { makeIntentStore, type PortalIntent } from "./core/intent";
import { isPaid, loadPlanState, planName, type PlanState } from "./core/planState";
import PortalAuthDialog from "./components/PortalAuthDialog";
import PlanDialogs from "./components/PlanDialogs";

export interface AuthDialogOptions {
  mode?: "signin" | "signup";
  plan?: string;
  next?: string;
}

type DialogKind = "upgrade" | "downgrade" | "cancel";

export interface PortalValue {
  config: PortalConfig;
  /** Shorthand for config.skin. */
  skin: PortalConfig["skin"];
  user: PortalUser | null;
  state: PlanState;
  /** Plan state couldn't load (e.g. the profile read failed). Buttons are disabled. */
  error: boolean;
  /** True while the Checkout return is waiting for the webhook to save the new plan. */
  confirmingPayment: boolean;
  welcome: boolean;
  refresh: () => Promise<PlanState>;
  openAuth: (options?: AuthDialogOptions) => void;
  signOut: () => Promise<void>;
  /** Stripe Checkout for a paid plan; falls back to the plan-saved flow when online payment is off (test mode).
      A plan with extra agreements (a waiver) needs them ticked first: without `agreements` ({id: version}) this
      opens the plan's own page (site.joinPath), where the boxes are. */
  startCheckout: (planId: string, returnTo?: string, agreements?: Record<string, string>, agreementSignatures?: Record<string, string>) => Promise<void>;
  joinFree: (planId: string) => Promise<void>;
  openBillingPortal: (returnTo?: string) => Promise<void>;
  openPlanDialog: (kind: DialogKind, planId: string) => void;
  closePlanDialog: () => void;
  planDialog: { kind: DialogKind; plan: string } | null;
  navigate: (to: string) => void;
  goToPricing: () => void;
}

const PortalContext = createContext<PortalValue | null>(null);

export function usePortal(): PortalValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside <PortalProvider>");
  return ctx;
}
/** Kept as the familiar name for site code (Navbar, PricingSection). */
export const useAuth = usePortal;

export function rememberTermsAccepted(version: string, prefix: string) {
  makeIntentStore(prefix).rememberTerms(version);
}

export function PortalProvider({ config, children }: { config: PortalConfig; children: ReactNode }) {
  const { data } = config;
  const intents = useMemo(() => makeIntentStore(config.site.storagePrefix), [config.site.storagePrefix]);
  const [location, navigate] = useLocation();
  const [user, setUser] = useState<PortalUser | null>(null);
  const [state, setState] = useState<PlanState>({ kind: "loading" });
  const [error, setError] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [auth, setAuth] = useState<{ open: boolean } & AuthDialogOptions>({ open: false });
  const [planDialog, setPlanDialog] = useState<{ kind: DialogKind; plan: string } | null>(null);
  const busy = useRef(false);
  const checkoutBusy = useRef(false);
  const userRef = useRef<PortalUser | null>(null);
  userRef.current = user;

  const refresh = useCallback(async () => {
    const u = userRef.current;
    try {
      const next = await loadPlanState(data, u?.id ?? null, { hasIntent: !!intents.read()?.plan });
      setState(next);
      setError(false);
      return next;
    } catch {
      setError(true);
      return { kind: "none" } as PlanState;
    }
  }, [data, intents]);

  const goToPricing = useCallback(() => {
    if (location === "/" || location === "") {
      document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate(config.site.pricingPath);
    }
  }, [location, navigate, config.site.pricingPath]);

  const openBillingPortal = useCallback(
    async (returnTo?: string) => {
      try {
        const res = await data.call<{ url: string }>("billingPortal", { returnUrl: window.location.origin + (returnTo ?? config.site.accountPath) });
        if (res?.url) window.location.assign(res.url);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't open billing right now.");
      }
    },
    [data, config.site.accountPath],
  );

  const joinFree = useCallback(
    async (planId: string) => {
      try {
        await data.call("membership", { plan: planId });
        intents.write(null);
        await refresh();
        toast.success(`You're on ${planName(planId)}. Upgrade any time.`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't save your plan. Please try again.");
      }
    },
    [data, intents, refresh],
  );

  const startCheckout = useCallback(
    async (planId: string, returnTo?: string, agreements?: Record<string, string>, agreementSignatures?: Record<string, string>) => {
      if (checkoutBusy.current) return;
      if (agreementsFor(planId).length && !agreements && config.site.joinPath) {
        navigate(`${config.site.joinPath}/${planId}`);
        return;
      }
      checkoutBusy.current = true;
      try {
        // `plan` as well as `kind`/`id`: the billing-checkout deployed before this PR reads `plan` only, so checkout
        // keeps working between merging this and redeploying the functions.
        const res = await data.call<{ enabled: boolean; url?: string }>("checkout", {
          plan: planId,
          kind: "plan",
          id: planId,
          returnTo: returnTo ?? config.site.accountPath,
          ...(agreements ? { agreements } : {}),
          ...(agreementSignatures && Object.keys(agreementSignatures).length ? { agreementSignatures } : {}),
        });
        if (res.enabled && res.url) {
          window.location.assign(res.url);
          return;
        }
        // Online payment is off for this member (test mode): save the plan as before.
        await joinFree(planId);
      } catch (err) {
        if (err instanceof PortalError && err.status === 409) {
          await refresh();
          toast.info(err.message);
          navigate(config.site.accountPath);
          return;
        }
        toast.error(err instanceof Error ? err.message : "Couldn't start checkout. Please try again.");
      } finally {
        checkoutBusy.current = false;
      }
    },
    [data, joinFree, refresh, navigate, config.site.accountPath, config.site.joinPath],
  );

  /** After sign-in with a plan held (spec §7): buy it, join it, or say they already have it. */
  const resume = useCallback(
    async (intent: PortalIntent) => {
      if (!intent.plan) {
        if (intent.next) navigate(intent.next);
        return;
      }
      const next = intent.next || config.site.accountPath;
      const current = await refresh();
      if (current.kind === "active" || current.kind === "past_due") {
        toast.info(`You're already on ${planName(current.plan)}. We didn't charge you again.`);
        navigate(config.site.accountPath);
        return;
      }
      if (!isPaid(intent.plan)) {
        await data.call("membership", { plan: intent.plan }).catch(() => undefined);
        await refresh();
        navigate(next);
        return;
      }
      await startCheckout(intent.plan, next);
    },
    [refresh, startCheckout, data, navigate, config.site.accountPath],
  );

  /** On every sign-in: save a ticked Terms box, then finish any held plan (once per sign-in). */
  const onSignedIn = useCallback(
    async (u: PortalUser) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const profile = await data.profile(u.id).catch(() => null);
        const accepted = intents.takeTerms() ?? (u.metadata?.terms_version as string | undefined) ?? null;
        const signedName = intents.takeTermsName() ?? (u.metadata?.terms_signed_name as string | undefined) ?? undefined;
        if (accepted && profile && profile.terms_version !== accepted) await data.saveTerms(u.id, accepted, signedName).catch(() => undefined);
        const fromAccount = typeof u.metadata?.pending_plan === "string" ? (u.metadata.pending_plan as string) : undefined;
        const local = intents.read();
        const plan = local?.plan ?? fromAccount;
        const intent: PortalIntent | null = plan ? { plan, next: local?.next ?? config.site.accountPath } : local;
        intents.write(null);
        if (fromAccount) void data.auth.setPendingPlan(null).catch(() => undefined);
        if (intent?.plan) await resume(intent);
        else if (local?.next) navigate(local.next);
        else {
          // Email confirmed on another device: the page to return to rides on the confirmation link (?next=/join/…).
          const urlNext = new URLSearchParams(window.location.search).get("next") ?? "";
          if (urlNext.startsWith("/") && !urlNext.startsWith("//") && !urlNext.includes("\\") && urlNext !== window.location.pathname) navigate(urlNext);
        }
      } finally {
        busy.current = false;
      }
    },
    [data, intents, resume, navigate, config.site.accountPath],
  );

  // Start, auth changes, and the Checkout return.
  useEffect(() => {
    void data.getSession().then((session) => {
      const u = session?.user ?? null;
      // refresh() reads userRef, which otherwise only updates on the next render: without this line the first load
      // ran as "nobody signed in" and a signed-in member saw the Log in prompt until some later refresh.
      userRef.current = u;
      setUser(u);
      void refresh().then((s) => {
        if (u && s.kind === "pending") void onSignedIn(u);
      });
    });
    const off = data.onAuthChange((event, session) => {
      const u = session?.user ?? null;
      userRef.current = u;
      setUser(u);
      if (event === "SIGNED_OUT") {
        setState({ kind: "anon" });
        return;
      }
      void refresh();
      // Supabase calls this listener while holding its auth lock; run our work afterwards.
      if ((event === "SIGNED_IN" || event === "PASSWORD_RECOVERY") && u && event === "SIGNED_IN") setTimeout(() => void onSignedIn(u), 0);
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ?billing=success | cancelled, and ?welcome=1 (spec §9).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get("billing");
    const isWelcome = params.get("welcome") === "1";
    if (!billing && !isWelcome) return;
    const clean = (goAccount: boolean) => {
      params.delete("billing");
      params.delete("welcome");
      const q = params.toString();
      const url = window.location.pathname + (q ? `?${q}` : "") + window.location.hash;
      if (goAccount && window.location.pathname !== config.site.accountPath) {
        navigate(config.site.accountPath + (isWelcome ? "?welcome=1" : ""));
      } else {
        history.replaceState(history.state, "", url);
      }
    };
    if (billing === "cancelled") {
      toast.info("No charge. Your account is ready. Finish your sign-up any time from Pricing or your account page.");
      clean(false);
      void refresh();
      return;
    }
    if (billing === "success") {
      toast.success("Payment received. Setting up your plan…");
      setConfirmingPayment(true);
      let tries = 0;
      const tick = async () => {
        const s = await refresh();
        if (s.kind === "active" || s.kind === "past_due") {
          setConfirmingPayment(false);
          setWelcome(true);
          clean(true);
          return;
        }
        if (++tries < 10) return void setTimeout(tick, 2000);
        setConfirmingPayment(false);
        toast.message("Payment received. Your plan will appear within a minute.", {
          action: { label: "Refresh", onClick: () => void refresh() },
        });
      };
      void tick();
      return;
    }
    if (isWelcome) {
      setWelcome(true);
      clean(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);

  // Another tab (or the daily check) may have changed the plan.
  useEffect(() => {
    const onFocus = () => {
      if (userRef.current) void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const openAuth = useCallback((options?: AuthDialogOptions) => {
    const o = options ?? {};
    if (o.plan) intents.write({ plan: o.plan, next: o.next ?? config.site.pricingPath, at: Date.now() });
    else if (o.next) intents.write({ ...(intents.read() ?? {}), next: o.next });
    setAuth({ open: true, ...o });
  }, [intents, config.site.pricingPath]);

  const signOut = useCallback(async () => {
    intents.write(null);
    await data.signOut().catch(() => undefined);
    setState({ kind: "anon" });
    toast.info("You've been logged out.");
  }, [data, intents]);

  const value: PortalValue = {
    config,
    skin: config.skin,
    user,
    state,
    error,
    confirmingPayment,
    welcome,
    refresh,
    openAuth,
    signOut,
    startCheckout,
    joinFree,
    openBillingPortal,
    openPlanDialog: (kind, plan) => setPlanDialog({ kind, plan }),
    closePlanDialog: () => setPlanDialog(null),
    planDialog,
    navigate,
    goToPricing,
  };

  return (
    <PortalContext.Provider value={value}>
      {children}
      <PortalAuthDialog open={auth.open} options={auth} onOpenChange={(o) => setAuth((a) => ({ ...a, open: o }))} />
      {planDialog && <PlanDialogs kind={planDialog.kind} plan={planDialog.plan} />}
    </PortalContext.Provider>
  );
}
