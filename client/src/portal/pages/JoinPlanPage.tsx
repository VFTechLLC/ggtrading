/* The private page for one plan: `${site.joinPath}/<plan id>`. It is how a hidden plan (visible: false in the
   catalog) is bought, since such a plan is on no pricing card and in no upgrade list: the link is sent to the
   customer. The page shows the plan, the Terms box and one box or "Read and sign" button per extra agreement (a waiver), then:
     signed out            → sign up or log in, and come back here
     no paid plan yet      → Stripe Checkout
     on another paid plan  → the usual upgrade (prorated today) or switch (on the renewal date) dialog
   Search engines are asked not to list it. It renders its own container only; the site adds header and footer. */

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { agreementsFor, findPlan, type Plan } from "@shared/catalog";
import { Loader2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import AgreementChecks, { acceptedAgreements, acceptedSignatures, agreementPrompt, missingAgreement, type AgreementsSigned } from "../components/AgreementChecks";
import PlanButton from "../components/PlanButton";
import { makeIntentStore } from "../core/intent";
import { planButtonFor, planName } from "../core/planState";
import { usePortal } from "../PortalProvider";

/** Asks search engines not to list the page it is on. */
export function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

export default function JoinPlanPage({
  planId,
  renderCard,
  notFound,
  className = "container py-10 sm:py-16 max-w-xl",
}: {
  planId: string;
  /** The site's own plan card (the same one its pricing section draws), with this page's boxes and button as its footer. */
  renderCard: (plan: Plan, footer: ReactNode) => ReactNode;
  notFound?: ReactNode;
  className?: string;
}) {
  const portal = usePortal();
  const { config, skin, state, user } = portal;
  const { site } = config;
  const target = findPlan(planId);
  const [terms, setTerms] = useState(false);
  const [signed, setSigned] = useState<AgreementsSigned>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useNoIndex();

  if (!target || target.amount <= 0) return <>{notFound ?? null}</>;

  const here = `${site.joinPath ?? ""}/${target.id}`;
  const info = planButtonFor(portal.error ? { kind: "loading" } : state, target.id);
  const cadence = target.interval === "year" ? "yearly" : "monthly";

  async function pay() {
    setError("");
    if (!terms) return setError("Please agree to the Terms of Service first.");
    const missing = missingAgreement(target!.id, signed);
    if (missing) return setError(agreementPrompt(missing));
    setBusy(true);
    try {
      if (user) await config.data.saveTerms(user.id, config.terms.version).catch(() => undefined);
      await portal.startCheckout(target!.id, site.accountPath, acceptedAgreements(target!.id), acceptedSignatures(target!.id, signed));
    } finally {
      setBusy(false);
    }
  }

  // Sign-in from this page comes back to this page. A plan picked earlier on the pricing cards is dropped first, so
  // signing in here never starts that plan's checkout.
  const signIn = (mode: "signup" | "signin") => {
    makeIntentStore(site.storagePrefix).write(null);
    portal.openAuth({ mode, next: here });
  };

  let footer: ReactNode;
  if (state.kind === "loading") {
    footer = (
      <p className={`flex items-center gap-2 text-sm ${skin.muted}`}>
        <Loader2 className="animate-spin" size={16} /> Loading your account…
      </p>
    );
  } else if (state.kind === "anon") {
    footer = (
      <div className="flex flex-col gap-3">
        <Button className={`w-full ${skin.primaryButton}`} onClick={() => signIn("signup")}>
          Create an account to continue
        </Button>
        <button type="button" className={`self-center text-xs ${skin.link}`} onClick={() => signIn("signin")}>
          Already a member? Log in
        </button>
      </div>
    );
  } else if (info.action === "checkout" || info.action === "finish-checkout") {
    footer = (
      <div className="flex flex-col gap-3">
        <label htmlFor="join-terms" className="flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75">
          <Checkbox id="join-terms" checked={terms} onCheckedChange={(v) => setTerms(v === true)} className="mt-0.5 border-white/30" />
          <span>
            I agree to the{" "}
            <a href={site.termsPath} target="_blank" rel="noopener" className={skin.link}>Terms of Service</a>, including that all sales are final.
          </span>
        </label>
        <AgreementChecks planId={target.id} idPrefix="join" value={signed} onChange={setSigned} />
        {error && <p role="alert" className="text-sm text-[oklch(0.72_0.2_22)]">{error}</p>}
        <Button className={`w-full mt-1 ${skin.primaryButton}`} disabled={busy} onClick={() => void pay()}>
          {busy ? <Loader2 className="animate-spin" size={16} /> : null} Continue to payment
        </Button>
        <p className={`text-xs text-center ${skin.muted}`}>Billed {cadence} through Stripe until you cancel. Sales tax is added where it applies.</p>
      </div>
    );
  } else if (info.action === "none" && (state.kind === "active" || state.kind === "past_due") && state.plan === target.id) {
    footer = (
      <div className="flex flex-col gap-3">
        <p className="text-sm">You're on {planName(target.id)}.</p>
        <Button className={`w-full ${skin.outlineButton}`} variant="outline" asChild><Link href={site.accountPath}>Open my account</Link></Button>
      </div>
    );
  } else {
    // On another paid plan: the same upgrade / switch / undo / fix-payment button the pricing cards use. The
    // upgrade and switch dialogs ask for the Terms and this plan's agreements themselves.
    footer = (
      <div className="flex flex-col gap-3">
        {(state.kind === "active" || state.kind === "past_due") && (
          <p className={`text-sm ${skin.muted}`}>
            You're on {planName(state.plan)} now. {agreementsFor(target.id).length ? "You'll be asked to agree to the Terms and the waiver before anything changes." : "You'll see the amount before anything changes."}
          </p>
        )}
        <PlanButton planId={target.id} />
      </div>
    );
  }

  return (
    <div className={className}>
      <p className={`text-xs font-mono tracking-widest uppercase mb-3 ${skin.muted}`}>Private invitation</p>
      <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={skin.heading}>{target.name}</h1>
      <p className={`mb-8 ${skin.muted}`}>This plan isn't listed on the site. It's available only from this link.</p>
      {renderCard(target, footer)}
    </div>
  );
}
