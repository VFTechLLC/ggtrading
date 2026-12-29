/* The three plan-change dialogs (spec §8, §12.4).
   Upgrade: shows the proration math from billing-change-plan preview, never just a total; confirm re-checks it.
   Downgrade: switch on the renewal date, keep everything until then.
   Cancel: keep / step down / continue cancelling, with optional reason chips. The offer never blocks cancelling. */

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { agreementsFor, findPlan, formatAmount } from "@shared/catalog";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PortalError } from "../config/types";
import { planName, stepDownFrom } from "../core/planState";
import { usePortal } from "../PortalProvider";
import AgreementChecks, { acceptedAgreements, acceptedSignatures, agreementPrompt, missingAgreement, type AgreementsSigned } from "./AgreementChecks";

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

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
}

const decline = (err: unknown) =>
  err instanceof PortalError && err.status === 402
    ? "Your card was declined. Nothing changed. Try another card under Update payment method."
    : err instanceof Error ? err.message : "Something went wrong. Please try again.";

export default function PlanDialogs({ kind, plan: planId }: { kind: "upgrade" | "downgrade" | "cancel"; plan: string }) {
  const { closePlanDialog } = usePortal();
  if (kind === "upgrade") return <UpgradeDialog planId={planId} onClose={closePlanDialog} />;
  if (kind === "downgrade") return <DowngradeDialog planId={planId} onClose={closePlanDialog} />;
  return <CancelDialog stepDownPlanId={planId} onClose={closePlanDialog} />;
}

function useSubscriptionId(): string | null {
  const { state } = usePortal();
  return state.kind === "active" || state.kind === "past_due" ? state.subscription.id : null;
}

function UpgradeDialog({ planId, onClose }: { planId: string; onClose: () => void }) {
  const portal = usePortal();
  const { config, skin } = portal;
  const target = findPlan(planId);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [signed, setSigned] = useState<AgreementsSigned>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    config.data
      .call<Preview>("changePlan", { mode: "preview", id: planId })
      .then((p) => live && setPreview(p))
      .catch((err) => live && setLoadError(err instanceof Error ? err.message : "Couldn't calculate the change."));
    return () => {
      live = false;
    };
  }, [config.data, planId]);

  async function confirm() {
    if (!preview) return;
    if (!agreed) return setError("Please agree to the Terms of Service for the new plan first.");
    const missing = missingAgreement(planId, signed);
    if (missing) return setError(agreementPrompt(missing));
    setBusy(true);
    setError("");
    try {
      await config.data.call("changePlan", { mode: "confirm", id: planId, termsVersion: config.terms.version, expectedChargeCents: preview.charge_today_cents, agreements: acceptedAgreements(planId), agreementSignatures: acceptedSignatures(planId, signed) });
      await portal.refresh();
      toast.success(`You're on ${target?.name ?? preview.to_name}.`);
      onClose();
    } catch (err) {
      if (err instanceof PortalError && err.status === 409 && err.data.preview) {
        setPreview(err.data.preview as Preview);
        setError("The amount changed. Please review again.");
      } else {
        setError(decline(err));
      }
    } finally {
      setBusy(false);
    }
  }

  const row = "flex justify-between gap-4 py-1";
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className={`sm:max-w-md ${skin.dialog}`}>
        <DialogHeader>
          <DialogTitle style={skin.heading}>Upgrade to {target?.name ?? preview?.to_name ?? planId}</DialogTitle>
          <DialogDescription className={skin.muted}>Effective today, {fmtDate(new Date().toISOString())}. Your billing date moves to today.</DialogDescription>
        </DialogHeader>
        {loadError && <p className="text-sm text-[oklch(0.72_0.2_22)]">{loadError}</p>}
        {!preview && !loadError && (
          <p className={`flex items-center gap-2 text-sm ${skin.muted}`}>
            <Loader2 className="animate-spin" size={16} /> Working out the prorated amount…
          </p>
        )}
        {preview && (
          <div className="text-sm">
            <div className={row}>
              <span>{preview.to_name}, one month from today</span>
              <span>{formatAmount(preview.new_month_cents)}</span>
            </div>
            <div className={row}>
              <span>Credit for unused {preview.from_name}</span>
              <span>−{formatAmount(preview.credit_cents)}</span>
            </div>
            <div className="h-px bg-current opacity-10 my-1.5" />
            <div className={`${row} font-semibold`}>
              <span>Charged today (before tax)</span>
              <span>{formatAmount(preview.charge_today_cents)}</span>
            </div>
            <p className={`text-xs mt-1 ${skin.muted}`}>
              Sales tax is {preview.tax_cents > 0 ? `about ${formatAmount(preview.tax_cents)}, ` : ""}calculated by Stripe at payment.
            </p>
            <p className="mt-3">
              Next charge: <strong>{formatAmount(preview.new_month_cents)}</strong> on {fmtDate(preview.next_charge_at)}, then {formatAmount(preview.new_month_cents)} each month.
            </p>
            <label htmlFor="upgrade-terms" className="mt-4 flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75">
              <Checkbox id="upgrade-terms" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5 border-white/30" />
              <span>
                I agree to the{" "}
                <a href={config.site.termsPath} target="_blank" rel="noopener" className={skin.link}>Terms of Service</a> for {preview.to_name}, {config.terms.including ?? "including that all sales are final"}.
              </span>
            </label>
            <AgreementChecks planId={planId} idPrefix="upgrade" value={signed} onChange={setSigned} className="mt-3" />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-[oklch(0.72_0.2_22)]">{error}</p>}
        <DialogFooter className="gap-2">
          <Button variant="ghost" className="text-white/70 hover:text-white" disabled={busy} onClick={onClose}>Not now</Button>
          <Button className={skin.primaryButton} disabled={!preview || busy} onClick={() => void confirm()}>
            {busy ? <Loader2 className="animate-spin" size={16} /> : null} Upgrade now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DowngradeDialog({ planId, onClose }: { planId: string; onClose: () => void }) {
  const portal = usePortal();
  const { config, skin, state } = portal;
  const target = findPlan(planId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState<AgreementsSigned>({});
  const renewsAt = state.kind === "active" ? state.renewsAt : null;

  async function confirm() {
    const missing = missingAgreement(planId, signed);
    if (missing) return setError(agreementPrompt(missing));
    setBusy(true);
    setError("");
    try {
      const res = await config.data.call<{ effective_at: string }>("changePlan", { mode: "schedule", id: planId, ...(agreementsFor(planId).length ? { agreements: acceptedAgreements(planId), agreementSignatures: acceptedSignatures(planId, signed) } : {}) });
      await portal.refresh();
      toast.success(`Switching to ${target?.name} on ${fmtDate(res.effective_at)}. Undo any time before then.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className={`sm:max-w-md ${skin.dialog}`}>
        <DialogHeader>
          <DialogTitle style={skin.heading}>Switch to {target?.name} on {fmtDate(renewsAt)}</DialogTitle>
          <DialogDescription className={skin.muted}>Nothing changes today and nothing is refunded.</DialogDescription>
        </DialogHeader>
        <div className="text-sm leading-relaxed">
          <p>
            You keep <strong>{planName(state.kind === "active" ? state.plan : planId)}</strong> until {fmtDate(renewsAt)}. You'll pay{" "}
            <strong>{target ? formatAmount(target.amount) : ""}/{target?.interval === "year" ? "year" : "month"}</strong> from then.
          </p>
          <p className={`mt-2 ${skin.muted}`}>You can undo this any time before {fmtDate(renewsAt)} on your account page or here on Pricing.</p>
          <AgreementChecks planId={planId} idPrefix="switch" value={signed} onChange={setSigned} className="mt-4" />
        </div>
        {error && <p role="alert" className="text-sm text-[oklch(0.72_0.2_22)]">{error}</p>}
        <DialogFooter className="gap-2">
          <Button variant="ghost" className="text-white/70 hover:text-white" disabled={busy} onClick={onClose}>Not now</Button>
          <Button className={skin.primaryButton} disabled={busy} onClick={() => void confirm()}>
            {busy ? <Loader2 className="animate-spin" size={16} /> : null} Switch on {fmtDate(renewsAt)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const REASONS = [
  { code: "too-expensive", label: "Too expensive" },
  { code: "not-using", label: "Not using it enough" },
  { code: "missing-features", label: "Missing features" },
  { code: "other", label: "Other" },
] as const;

function CancelDialog({ stepDownPlanId, onClose }: { stepDownPlanId?: string; onClose: () => void }) {
  const portal = usePortal();
  const { config, skin, state } = portal;
  const subId = useSubscriptionId();
  const current = state.kind === "active" || state.kind === "past_due" ? state.plan : null;
  const lower = stepDownPlanId ? findPlan(stepDownPlanId) : current ? stepDownFrom(current) : undefined;
  const endsAt = state.kind === "active" ? state.renewsAt : null;
  const [reason, setReason] = useState<string>("");
  const [other, setOther] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(stepDownTo?: string) {
    if (!subId) return;
    setBusy(true);
    setError("");
    try {
      const reasonCode = reason === "other" ? `other:${other}` : reason || undefined;
      const res = await config.data.call<{ effective_at: string | null }>("cancel", { subscription: subId, reason: reasonCode, stepDownTo });
      await portal.refresh();
      if (stepDownTo) toast.success(`Switching to ${findPlan(stepDownTo)?.name} on ${fmtDate(res.effective_at)}. Undo any time before then.`);
      else toast.success(`Cancelled. You keep ${planName(current)} until ${fmtDate(res.effective_at ?? endsAt)}.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className={`sm:max-w-md ${skin.dialog}`}>
        <DialogHeader>
          <DialogTitle style={skin.heading}>Cancel {planName(current)}?</DialogTitle>
          <DialogDescription className={skin.muted}>
            You keep {planName(current)} until {fmtDate(endsAt)}. Sales are final, so this month isn't refunded.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <Button className={skin.primaryButton} disabled={busy} onClick={onClose}>
            Keep my {planName(current)}
          </Button>
          {lower && (
            <Button variant="outline" className={skin.outlineButton} disabled={busy} onClick={() => void send(lower.id)}>
              Step down to {lower.name} on {fmtDate(endsAt)}
            </Button>
          )}

          <div className="mt-2">
            <p className={`text-xs mb-2 ${skin.muted}`}>Why are you leaving? (optional)</p>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  onClick={() => setReason(reason === r.code ? "" : r.code)}
                  className={`px-3 py-1 rounded-full text-xs border transition-colors ${reason === r.code ? skin.primaryButton : skin.outlineButton}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            {reason === "other" && (
              <Textarea className="mt-2" rows={2} maxLength={450} placeholder="Anything you'd like us to know?" value={other} onChange={(e) => setOther(e.target.value)} />
            )}
          </div>

          <button type="button" disabled={busy} onClick={() => void send()} className={`self-center text-sm underline mt-1 ${skin.link} disabled:opacity-50`}>
            {busy ? "Cancelling…" : `Continue cancelling, ends ${fmtDate(endsAt)}`}
          </button>
        </div>
        {error && <p role="alert" className="text-sm text-[oklch(0.72_0.2_22)]">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
