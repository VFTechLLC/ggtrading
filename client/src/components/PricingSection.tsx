/* GG Trading Pricing / Membership section (skin).
   Cards come from shared/catalog.json (add or remove plans there; no code change). Each card's button follows the
   portal's plan rules (your plan / upgrade / switch on <date> / step down / keep), from PlanButton in the portal kit. */

import { useAuth } from "@/contexts/AuthContext";
import { PlanCard } from "@/portal";
import { findPlan, visiblePlans } from "@shared/catalog";

export default function PricingSection() {
  const { state } = useAuth();
  const plans = visiblePlans();
  const cols = Math.min(plans.length, 4);
  const onPaid = state.kind === "active" || state.kind === "past_due";
  const onFree = state.kind === "on_plan";

  return (
    <section id="pricing" className="py-16 sm:py-24 relative bg-[oklch(0.09_0.03_265)]">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[oklch(0.48_0.26_292)/40%] to-transparent" />
      <div className="absolute inset-0 neural-grid opacity-10" />

      <div className="container relative z-10">
        <div className="text-center mb-10 sm:mb-16 max-w-2xl mx-auto">
          <span className="text-xs font-mono tracking-widest uppercase text-[oklch(0.62_0.22_292)] mb-3 block">Membership</span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight mb-4" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Choose Your
            <br />
            <span className="gradient-text-violet-blue">Trading Edge</span>
          </h2>
          <p className="text-white/60 text-base sm:text-lg leading-relaxed">Transparent pricing. No hidden fees. Cancel anytime.</p>
        </div>

        <div
          className={`grid grid-cols-1 gap-5 sm:gap-6 max-w-5xl mx-auto ${cols >= 2 ? "sm:grid-cols-2" : ""} ${cols >= 3 ? "lg:grid-cols-3" : ""} ${cols >= 4 ? "xl:grid-cols-4" : ""}`}
        >
          {plans.map((plan) => (
            <div key={plan.id} className="text-white">
              <PlanCard plan={plan} />
            </div>
          ))}
        </div>

        <p className="text-center text-xs text-white/40 mt-6 sm:mt-8">
          {onPaid
            ? `You're on ${findPlan(state.kind === "active" || state.kind === "past_due" ? state.plan : null)?.name}. Changes and cancellation are on your account page.`
            : onFree
            ? "You're on Free. Upgrade any time from here or your account page."
            : "Sales are final. Cancel anytime from your account page; your plan runs to the end of the paid month."}
        </p>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[oklch(0.68_0.19_162)/30%] to-transparent" />
    </section>
  );
}
