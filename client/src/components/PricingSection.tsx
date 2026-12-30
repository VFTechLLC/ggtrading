/* GG Trading Pricing / Membership section (skin).
   Design: four tiers on near-black — Space Grotesk headline, faint violet hairline cards, bright violet outline on the featured tier.
   One card per visible catalog plan, drawn by PricingCard (the card design and each plan's look live there).
   Red is NOT used here — only on loss/risk labels elsewhere. */

import { useAuth } from "@/contexts/AuthContext";
import { currentPlanId, planName, type PlanState } from "@/portal";
import { visiblePlans } from "@shared/catalog";
import PricingCard, { body, display } from "./PricingCard";

/** Signed-out footer line vs. one that tells a member where they stand. */
function footerFor(state: PlanState) {
  if (state.kind === "active" || state.kind === "past_due") return `You're on ${planName(state.plan)}. Changes and cancellation are on your account page.`;
  if (state.kind === "on_plan" || state.kind === "pending") return `You're on ${planName(state.plan)}. Upgrade any time from here or your account page.`;
  return "Sales are final. Cancel anytime from your account page; your plan runs to the end of the paid month.";
}

export default function PricingSection() {
  const { state } = useAuth();
  const plans = visiblePlans();
  const current = currentPlanId(state);

  return (
    <section id="pricing" className="relative bg-[#04040c] py-16 sm:py-24 overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/35 to-transparent" />

      <div className="container relative z-10">
        <div className="text-center mb-16 sm:mb-24">
          <h2 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] tracking-tight text-white" style={display}>
            Choose Your Plan
          </h2>
          <div className="mx-auto mt-5 sm:mt-7 h-[2px] w-40 sm:w-56 rounded-full bg-gradient-to-r from-transparent via-[#a070ff]/70 to-transparent" />
          <p className="mt-6 sm:mt-8 text-xs sm:text-sm uppercase tracking-[0.28em] text-white/55 font-medium" style={body}>
            {plans.length === 4 ? "Four" : plans.length} tiers. One mission. Your edge.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-5 xl:gap-x-8 gap-y-24 xl:gap-y-8 max-w-md sm:max-w-3xl xl:max-w-none mx-auto">
          {plans.map((plan) => (
            <PricingCard key={plan.id} plan={plan} isCurrent={current === plan.id} />
          ))}
        </div>

        <p className="text-center text-xs text-white/30 mt-8 sm:mt-10">{footerFor(state)}</p>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/25 to-transparent" />
    </section>
  );
}
