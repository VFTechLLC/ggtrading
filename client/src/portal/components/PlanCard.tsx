/* A pricing card for one catalog plan: name, price, tagline, features, badge, highlight, and a PlanButton.
   Everything text comes from shared/catalog.json; everything visual from config.skin. */

import { formatAmount, type Plan } from "@shared/catalog";
import { Check, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { usePortal } from "../PortalProvider";
import PlanButton from "./PlanButton";

/** `footer` replaces the PlanButton (the private plan page puts its agreement boxes and button there). */
export default function PlanCard({ plan, footer }: { plan: Plan; footer?: ReactNode }) {
  const { config } = usePortal();
  const skin = config.skin;
  const tier = skin.tier[plan.id] ?? skin.tier.default;
  const panel = plan.highlight ? skin.panelFeatured : tier.panel ?? skin.panel;

  return (
    <div className={`relative flex flex-col rounded-xl p-5 sm:p-6 transition-all duration-300 ${panel}`}>
      {plan.badge && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <span className={`px-3 py-1 rounded-full text-xs font-bold font-mono tracking-wide whitespace-nowrap ${skin.badge}`}>{plan.badge}</span>
        </div>
      )}
      <div className="mb-5 sm:mb-6">
        <div className="flex items-center gap-2 mb-1">
          {plan.highlight && <Zap size={14} />}
          <span className="text-sm font-bold tracking-wider uppercase" style={skin.heading}>{plan.name}</span>
        </div>
        <div className="flex items-baseline gap-1 mt-2">
          <span className="text-3xl sm:text-4xl font-extrabold" style={skin.heading}>
            {plan.amount > 0 ? formatAmount(plan.amount) : "Free"}
          </span>
          {plan.amount > 0 && <span className="text-sm opacity-50">/{plan.interval === "year" ? "year" : "month"}</span>}
        </div>
        <p className="text-xs mt-1 opacity-60">{plan.tagline}</p>
      </div>
      <div className="h-px bg-current opacity-10 mb-4 sm:mb-5" />
      <ul className="flex flex-col gap-2 sm:gap-2.5 mb-6 sm:mb-8 flex-1">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 sm:gap-2.5 text-xs sm:text-sm opacity-80">
            <Check size={13} className={`flex-shrink-0 mt-0.5 ${tier.check}`} />
            {feature}
          </li>
        ))}
      </ul>
      {footer ?? <PlanButton planId={plan.id} />}
    </div>
  );
}
