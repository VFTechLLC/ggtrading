/* One button per pricing card. Its label and action come from planButtonFor() (spec §2.1), so adding a plan or
   changing prices never touches this file. */

import { Button } from "@/components/ui/button";
import { useState } from "react";
import { toast } from "sonner";
import { PortalError } from "../config/types";
import { planButtonFor, planName } from "../core/planState";
import { usePortal } from "../PortalProvider";

export default function PlanButton({ planId, className = "", size = "default" }: { planId: string; className?: string; size?: "default" | "sm" | "lg" }) {
  const portal = usePortal();
  const { state, config } = portal;
  const [busy, setBusy] = useState(false);
  const info = planButtonFor(portal.error ? { kind: "loading" } : state, planId);
  const tier = config.skin.tier[planId] ?? config.skin.tier.default;
  const base = info.variant === "primary" ? tier.cta : info.variant === "outline" ? config.skin.outlineButton : config.skin.ghostButton;

  async function onClick() {
    const sub = state.kind === "active" || state.kind === "past_due" ? state.subscription : null;
    try {
      setBusy(true);
      switch (info.action) {
        case "signup":
          portal.openAuth({ mode: "signup", plan: planId, next: config.site.pricingPath });
          break;
        case "checkout":
        case "finish-checkout":
          await portal.startCheckout(planId, config.site.pricingPath);
          break;
        case "free":
          await portal.joinFree(planId);
          break;
        case "upgrade":
        case "downgrade":
        case "stepdown":
          portal.openPlanDialog(info.action === "stepdown" ? "cancel" : info.action, planId);
          break;
        case "keep":
        case "undo":
          if (!sub) break;
          await config.data.call("resume", { subscription: sub.id });
          await portal.refresh();
          toast.success(info.action === "keep" ? `Welcome back. Your ${planName(state.kind === "active" || state.kind === "past_due" ? state.plan : "")} plan continues.` : "Change undone. Your plan continues.");
          break;
        case "fix-payment":
          await portal.openBillingPortal(config.site.accountPath);
          break;
        default:
          break;
      }
    } catch (err) {
      toast.error(err instanceof PortalError || err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      className={`w-full font-semibold transition-all duration-150 active:scale-[0.97] ${base} ${className}`}
      variant={info.variant === "primary" ? "default" : "outline"}
      disabled={info.disabled || busy || (portal.error && info.action !== "none")}
      title={portal.error ? "Can't load your account right now." : undefined}
      onClick={() => void onClick()}
      size={size}
    >
      {busy ? "Working…" : info.label}
    </Button>
  );
}
