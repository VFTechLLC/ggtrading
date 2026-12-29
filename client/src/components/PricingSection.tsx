/* GG Trading Pricing / Membership section (skin).
   Cards come from shared/catalog.json: plans, prices, features and each card's look tokens. Add, remove or reprice a plan
   there and this section follows; no code change. Each card's button follows the portal's plan rules
   (your plan / upgrade / switch on <date> / step down / keep), from PlanButton in the portal kit. */

import PricingCard from "@/components/PricingCard";
import { useAuth } from "@/contexts/AuthContext";
import { findPlan, visiblePlans } from "@shared/catalog";

const COUNT_WORDS = ["", "One tier", "Two tiers", "Three tiers", "Four tiers", "Five tiers", "Six tiers"];

export default function PricingSection() {
  const { state } = useAuth();
  const plans = visiblePlans();
  const cols = Math.min(plans.length, 4);
  const current = state.kind === "active" || state.kind === "past_due" || state.kind === "on_plan" ? findPlan(state.plan) : undefined;
  const onPaid = state.kind === "active" || state.kind === "past_due";
  const anyOrnament = plans.some((p) => p.ornament);

  return (
    <section id="pricing" className="relative bg-[#04040c] py-16 sm:py-24 overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/35 to-transparent" />

      <div className="container relative z-10">
        <div className={`text-center ${anyOrnament ? "mb-16 sm:mb-24" : "mb-10 sm:mb-16"}`}>
          <h2 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] tracking-tight text-white" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Choose Your Plan
          </h2>
          <div className="mx-auto mt-5 sm:mt-7 h-[2px] w-40 sm:w-56 rounded-full bg-gradient-to-r from-transparent via-[#a070ff]/70 to-transparent" />
          <p className="mt-6 sm:mt-8 text-xs sm:text-sm uppercase tracking-[0.28em] text-white/55 font-medium" style={{ fontFamily: "'Inter', sans-serif" }}>
            {COUNT_WORDS[plans.length] ?? `${plans.length} tiers`}. One mission. Your edge.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 gap-x-5 xl:gap-x-8 gap-y-24 xl:gap-y-8 max-w-md mx-auto ${cols >= 2 ? "sm:grid-cols-2 sm:max-w-3xl" : ""} ${
            cols === 3 ? "xl:grid-cols-3 xl:max-w-5xl" : ""
          } ${cols >= 4 ? "xl:grid-cols-4 xl:max-w-none" : ""}`}
        >
          {plans.map((plan) => (
            <PricingCard key={plan.id} plan={plan} />
          ))}
        </div>

        <p className="text-center text-xs text-white/30 mt-8 sm:mt-10">
          {current && onPaid
            ? `You're on ${current.name}. Changes and cancellation are on your account page.`
            : current
            ? `You're on ${current.name}. Upgrade any time from here or your account page.`
            : "Sales are final. Cancel anytime from your account page; your plan runs to the end of the paid month."}
        </p>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/25 to-transparent" />
    </section>
  );
}
