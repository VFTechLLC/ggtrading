/* GG Trading Pricing / Membership section (skin).
   Design: four tiers on near-black — Space Grotesk headline, faint violet hairline cards, bright violet outline on the featured tier.
   Everything written on a card (name, price, features, button text) comes from shared/catalog.json; this file only
   holds the look: an icon, accent colour, ornament and glow per plan id, with a default for any new plan.
   Each button follows the portal's plan rules (your plan / upgrade / switch on <date> / step down / keep), from
   PlanButton in the portal kit. Red is NOT used here — only on loss/risk labels elsewhere. */

import { useAuth } from "@/contexts/AuthContext";
import { currentPlanId, planName, PlanButton, type PlanState } from "@/portal";
import { formatAmount, visiblePlans } from "@shared/catalog";
import type { ReactNode } from "react";

const SILVER = "#c9c2e6";
const ICE = "#b7a3ff";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const BarsIcon = () => (
  <svg viewBox="0 0 32 32" width="34" height="34" fill="currentColor" aria-hidden>
    <rect x="3" y="17" width="6" height="12" rx="1" />
    <rect x="13" y="11" width="6" height="18" rx="1" />
    <rect x="23" y="4" width="6" height="25" rx="1" />
  </svg>
);
const TrendIcon = () => (
  <svg viewBox="0 0 36 32" width="40" height="34" {...stroke} aria-hidden>
    <path d="M3 22 13 12l6 6L32 5" />
    <path d="M24 4.5h8.5V13" />
    <path d="M3 29h30" />
  </svg>
);
const ShieldStarIcon = () => (
  <svg viewBox="0 0 32 36" width="34" height="38" aria-hidden>
    <path d="M16 2 4 6.5v10.2c0 7.6 5 13.6 12 16.8 7-3.2 12-9.2 12-16.8V6.5L16 2Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="m16 9.5 2.35 4.9 5.35.700-3.9 3.75.950 5.35L16 21.6l-4.75 2.6.950-5.35-3.9-3.75 5.35-.700L16 9.5Z" fill="currentColor" />
  </svg>
);
const CrownIcon = () => (
  <svg viewBox="0 0 36 32" width="40" height="36" {...stroke} aria-hidden>
    <path d="M5 23 3 8l8.5 7L18 4l6.5 11L33 8l-2 15H5Z" />
    <path d="M6 28h24" />
    <circle cx="18" cy="3" r="1.2" fill="currentColor" />
    <circle cx="3" cy="7" r="1.2" fill="currentColor" />
    <circle cx="33" cy="7" r="1.2" fill="currentColor" />
  </svg>
);
const CheckDot = ({ color }: { color: string }) => (
  <svg viewBox="0 0 20 20" width="20" height="20" className="flex-shrink-0" aria-hidden>
    <circle cx="10" cy="10" r="10" fill={color} />
    <path d="m5.6 10.3 3 3 5.8-6.2" fill="none" stroke="#06070a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const DiscordDot = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill={color} className="flex-shrink-0 -mx-px" aria-hidden>
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057.1 18.08.114 18.1.132 18.11a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
  </svg>
);

/* Small coin that marks the 1-on-1 with Brandon line. */
const CoinDot = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" className="flex-shrink-0 -mx-0.5" aria-hidden>
    <circle cx="12" cy="12" r="11.5" fill={color} />
    <circle cx="12" cy="12" r="9.2" fill="none" stroke="#06070a" strokeOpacity="0.45" strokeWidth="0.8" strokeDasharray="1 1.6" />
    <path d="m12 5.4 1.95 4.2 4.6.55-3.4 3.15.9 4.55L12 15.6l-4.05 2.25.9-4.55-3.4-3.15 4.6-.55L12 5.4Z" fill="#06070a" />
  </svg>
);

/* Silver medallion that sits on the Elite card. */
const Coin = () => (
  <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)]" aria-hidden>
    <defs>
      <radialGradient id="gg-coin-face" cx="35%" cy="28%" r="85%">
        <stop offset="0" stopColor="#f4f5f7" />
        <stop offset="0.45" stopColor="#aeb1b8" />
        <stop offset="1" stopColor="#4c4f57" />
      </radialGradient>
      <linearGradient id="gg-coin-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.5" stopColor="#8d9098" />
        <stop offset="1" stopColor="#2e3036" />
      </linearGradient>
      <linearGradient id="gg-coin-emboss" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fbfbfc" />
        <stop offset="1" stopColor="#7d8088" />
      </linearGradient>
    </defs>
    <circle cx="60" cy="60" r="58" fill="url(#gg-coin-rim)" />
    <circle cx="60" cy="60" r="52" fill="url(#gg-coin-face)" />
    <circle cx="60" cy="60" r="45" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="1.5 3" />
    <path
      d="m60 26 9.4 20.3 22.2 2.7-16.4 15.2 4.3 21.9L60 75.2 40.5 86.1l4.3-21.9L28.4 49l22.2-2.7L60 26Z"
      fill="url(#gg-coin-emboss)"
      stroke="#3b3d44"
      strokeOpacity="0.55"
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M22 44a40 40 0 0 1 30-23" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/* Cut diamond that crowns the Elite Plus card. */
const Diamond = () => (
  <svg viewBox="0 0 160 124" className="w-full h-full drop-shadow-[0_0_22px_rgba(150,110,255,0.6)]" aria-hidden>
    <defs>
      <linearGradient id="gg-gem-a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="1" stopColor="#b79cff" />
      </linearGradient>
      <linearGradient id="gg-gem-b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e3d8ff" />
        <stop offset="1" stopColor="#6d47d9" />
      </linearGradient>
    </defs>
    <g stroke="#f6f1ff" strokeOpacity="0.8" strokeWidth="0.8" strokeLinejoin="round">
      <path d="M40 6h80l34 34H6L40 6Z" fill="url(#gg-gem-a)" />
      <path d="M40 6 58 40H6L40 6Z" fill="#ddd0ff" />
      <path d="M120 6 102 40h52L120 6Z" fill="#c4b0fb" />
      <path d="M40 6h80L102 40H58L40 6Z" fill="#f8f4ff" />
      <path d="M80 6 58 40h44L80 6Z" fill="#ffffff" />
      <path d="M6 40h148L80 120 6 40Z" fill="url(#gg-gem-b)" />
      <path d="M6 40h52l22 80L6 40Z" fill="#9a7cf0" />
      <path d="M154 40h-52L80 120l74-80Z" fill="#7a55e0" />
      <path d="M58 40h44L80 120 58 40Z" fill="#efe8ff" />
    </g>
  </svg>
);

/* The look of each plan, by catalog id. A plan not listed here still gets a card: BarsIcon, silver, no ornament. */
interface TierLook {
  icon: ReactNode;
  accent: string;
  /** Ice outline and glow, for the plan the site wants to lead with. */
  glow?: boolean;
  ornament?: "coin" | "diamond";
  /** The last feature gets the Discord mark instead of a check. */
  discordLast?: boolean;
}

const defaultLook: TierLook = { icon: <BarsIcon />, accent: SILVER };
const looks: Record<string, TierLook> = {
  free: { icon: <BarsIcon />, accent: SILVER },
  pro: { icon: <TrendIcon />, accent: ICE },
  elite: { icon: <ShieldStarIcon />, accent: SILVER, ornament: "coin", discordLast: true },
  eliteplus: { icon: <CrownIcon />, accent: ICE, glow: true, ornament: "diamond", discordLast: true },
};

// Same faces as the hero: Space Grotesk for display, Inter for body.
const display = { fontFamily: "'Space Grotesk', sans-serif" };
const body = { fontFamily: "'Inter', sans-serif" };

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
          {plans.map((plan) => {
            const lk = looks[plan.id] ?? defaultLook;
            const [headline, ...rest] = plan.features;
            const isCurrent = current === plan.id;
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-xl bg-[linear-gradient(180deg,#0d0c1f_0%,#080816_100%)] px-6 pt-8 pb-6 ${
                  isCurrent
                    ? "border-2 border-[#22c55e] shadow-[0_0_30px_rgba(34,197,94,0.22),inset_0_0_22px_rgba(34,197,94,0.05)]"
                    : lk.glow
                    ? "border-2 border-[#a070ff] shadow-[0_0_36px_rgba(139,92,246,0.38),inset_0_0_24px_rgba(139,92,246,0.08)]"
                    : "border border-[#8b5cf6]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                }`}
              >
                {isCurrent && (
                  <span
                    className="absolute -top-3.5 left-5 z-10 rounded-full bg-[#22c55e] px-3 py-1 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-[#04140a] shadow-[0_0_16px_rgba(34,197,94,0.45)]"
                    style={display}
                  >
                    Current plan
                  </span>
                )}
                {lk.ornament === "coin" && (
                  <div className="pointer-events-none absolute -top-[4.25rem] left-1/2 -translate-x-1/2 xl:translate-x-0 xl:left-auto xl:right-[30%] w-[6.5rem] h-[6.5rem]">
                    <Coin />
                  </div>
                )}
                {lk.ornament === "diamond" && (
                  <div className="pointer-events-none absolute -top-[5.25rem] left-1/2 -translate-x-1/2 xl:translate-x-0 xl:left-auto xl:right-[24%] w-[8.5rem] h-[6.6rem]">
                    <Diamond />
                  </div>
                )}

                <div className={`flex items-center justify-center gap-4 ${lk.ornament ? "pt-5" : ""}`} style={{ color: lk.accent }}>
                  {lk.icon}
                  <span className="text-2xl font-bold uppercase tracking-[0.04em] text-white" style={display}>
                    {plan.name}
                  </span>
                </div>

                <div className={`h-px bg-[#8b5cf6]/20 ${lk.ornament ? "mt-4" : "mt-6"}`} />

                <div className="flex items-baseline gap-2 py-5 pl-2">
                  <span className="text-[3.4rem] leading-none font-extrabold tracking-tight text-white" style={display}>
                    {formatAmount(plan.amount)}
                  </span>
                  {plan.amount > 0 && (
                    <span className="text-base text-white/60" style={body}>
                      /{plan.interval === "year" ? "year" : "month"}
                    </span>
                  )}
                </div>

                <div className="h-px bg-[#8b5cf6]/20" />

                <ul className="flex flex-col gap-4 pt-6 pb-8 flex-1">
                  {plan.spotlight && headline && (
                    <li className="flex items-center gap-3.5 text-[0.95rem] leading-snug font-semibold text-white" style={body}>
                      <CoinDot color={lk.accent} />
                      {headline}
                    </li>
                  )}
                  {(plan.spotlight ? rest : plan.features).map((feature, i, all) => (
                    <li key={feature} className="flex items-center gap-3.5 text-[0.95rem] leading-snug text-white/75" style={body}>
                      {lk.discordLast && i === all.length - 1 ? <DiscordDot color={lk.accent} /> : <CheckDot color={lk.accent} />}
                      {feature}
                    </li>
                  ))}
                </ul>

                <PlanButton
                  bare
                  planId={plan.id}
                  className={`w-full h-14 rounded-lg text-sm font-bold uppercase tracking-[0.12em] transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a070ff]/60`}
                  style={display}
                />
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-white/30 mt-8 sm:mt-10">{footerFor(state)}</p>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/25 to-transparent" />
    </section>
  );
}
