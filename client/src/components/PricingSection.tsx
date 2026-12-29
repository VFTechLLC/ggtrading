/* GG Trading Pricing / Membership Section
   Design: four tiers on true black — brushed-silver headline, hairline cards, ice-blue glow on Elite Plus.
   Prices come from shared/prices.json. Red is NOT used here — only on loss/risk labels elsewhere.
   Layout: 1 column on phones, 2 on tablets, 4 across on desktop. */

import { useAuth } from "@/contexts/AuthContext";
import type { Plan } from "@/lib/supabase";
import { formatAmount, planPrice } from "@shared/prices";
import type { ReactNode } from "react";

const SILVER = "#b9bcc4";
const ICE = "#a9c4f5";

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
  <svg viewBox="0 0 160 124" className="w-full h-full drop-shadow-[0_0_22px_rgba(150,190,255,0.55)]" aria-hidden>
    <defs>
      <linearGradient id="gg-gem-a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="1" stopColor="#9fc0f4" />
      </linearGradient>
      <linearGradient id="gg-gem-b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#dbe8ff" />
        <stop offset="1" stopColor="#5f86c9" />
      </linearGradient>
    </defs>
    <g stroke="#f3f8ff" strokeOpacity="0.8" strokeWidth="0.8" strokeLinejoin="round">
      <path d="M40 6h80l34 34H6L40 6Z" fill="url(#gg-gem-a)" />
      <path d="M40 6 58 40H6L40 6Z" fill="#cfe0fb" />
      <path d="M120 6 102 40h52L120 6Z" fill="#b5cdf5" />
      <path d="M40 6h80L102 40H58L40 6Z" fill="#f6faff" />
      <path d="M80 6 58 40h44L80 6Z" fill="#ffffff" />
      <path d="M6 40h148L80 120 6 40Z" fill="url(#gg-gem-b)" />
      <path d="M6 40h52l22 80L6 40Z" fill="#8fb0e8" />
      <path d="M154 40h-52L80 120l74-80Z" fill="#6f95d6" />
      <path d="M58 40h44L80 120 58 40Z" fill="#e4eeff" />
    </g>
  </svg>
);

interface Tier {
  id: Plan;
  name: string;
  icon: ReactNode;
  /** The headline perk: shown first, in white, with a coin instead of a check. */
  spotlight?: string;
  features: string[];
  /** The last feature gets the Discord mark instead of a check. */
  discordLast?: boolean;
  cta: string;
  accent: string;
  glow?: boolean;
  ornament?: "coin" | "diamond";
}

const tiers: Tier[] = [
  {
    id: "free",
    name: planPrice("free").name,
    icon: <BarsIcon />,
    features: ["Access to Free Resources", "Market Insights (Delayed)", "Basic Community Access", "Limited Tools"],
    cta: "Get Started",
    accent: SILVER,
  },
  {
    id: "pro",
    name: planPrice("pro").name,
    icon: <TrendIcon />,
    features: ["All Basic Features", "Real-Time Market Data", "Advanced Charting Tools", "Pro Watchlists & Alerts", "Priority Community Access"],
    cta: "Go Pro",
    accent: ICE,
  },
  {
    id: "elite",
    name: planPrice("elite").name,
    icon: <ShieldStarIcon />,
    spotlight: "Monthly 1-on-1 with Brandon",
    features: ["All Pro Features", "Elite Market Analysis", "Advanced Risk Tools", "Private Discord Community"],
    discordLast: true,
    cta: "Join Elite",
    accent: SILVER,
    ornament: "coin",
  },
  {
    id: "eliteplus",
    name: planPrice("eliteplus").name,
    icon: <CrownIcon />,
    spotlight: "Weekly 1-on-1 with Brandon (4x/mo)",
    features: ["All Elite Features", "Institutional Grade Analytics", "Custom Strategy Builder", "VIP Discord Community"],
    discordLast: true,
    cta: "Unlock Elite Plus",
    accent: ICE,
    glow: true,
    ornament: "diamond",
  },
];

const condensed = { fontFamily: "'Barlow Condensed', 'Inter', sans-serif" };
const grotesk = { fontFamily: "'Inter', sans-serif" };

export default function PricingSection() {
  const { join, plan: currentPlan } = useAuth();

  return (
    <section id="pricing" className="relative bg-black py-16 sm:py-24 overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

      <div className="container relative z-10">
        <div className="text-center mb-16 sm:mb-24">
          <h2
            className="uppercase leading-[0.95] text-[clamp(3rem,10vw,7.5rem)] tracking-[0.01em] bg-clip-text text-transparent"
            style={{
              fontFamily: "'Anton', 'Space Grotesk', sans-serif",
              backgroundImage: "linear-gradient(180deg, #ffffff 0%, #e9eaee 38%, #a3a6ae 62%, #d7d9de 100%)",
              filter: "drop-shadow(0 0 28px rgba(255,255,255,0.12))",
            }}
          >
            Choose Your Edge
          </h2>
          <div className="mx-auto mt-5 sm:mt-7 h-[3px] w-40 sm:w-56 rounded-full bg-gradient-to-r from-transparent via-white/55 to-transparent" />
          <p className="mt-6 sm:mt-8 text-sm sm:text-xl uppercase tracking-[0.28em] text-white/60 font-medium" style={condensed}>
            Four tiers. One mission. Your edge.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-5 xl:gap-x-8 gap-y-24 xl:gap-y-8 max-w-md sm:max-w-3xl xl:max-w-none mx-auto">
          {tiers.map((tier) => (
            <div
              key={tier.id}
              className={`relative flex flex-col rounded-[5px] bg-[linear-gradient(180deg,#0b0c10_0%,#050608_100%)] px-6 pt-8 pb-6 ${
                tier.glow
                  ? "border border-[#a9c4f5]/80 shadow-[0_0_34px_rgba(120,165,255,0.28),inset_0_0_24px_rgba(120,165,255,0.07)]"
                  : "border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
              }`}
            >
              {tier.ornament === "coin" && (
                <div className="pointer-events-none absolute -top-[4.25rem] left-1/2 -translate-x-1/2 xl:translate-x-0 xl:left-auto xl:right-[30%] w-[6.5rem] h-[6.5rem]">
                  <Coin />
                </div>
              )}
              {tier.ornament === "diamond" && (
                <div className="pointer-events-none absolute -top-[5.25rem] left-1/2 -translate-x-1/2 xl:translate-x-0 xl:left-auto xl:right-[24%] w-[8.5rem] h-[6.6rem]">
                  <Diamond />
                </div>
              )}

              <div className={`flex items-center justify-center gap-4 ${tier.ornament ? "pt-5" : ""}`} style={{ color: tier.accent }}>
                {tier.icon}
                <span className="text-[1.7rem] font-extrabold uppercase tracking-[0.04em] text-white" style={grotesk}>
                  {tier.name}
                </span>
              </div>

              <div className={`h-px bg-white/15 ${tier.ornament ? "mt-4" : "mt-6"}`} />

              <div className="flex items-baseline gap-2 py-5 pl-2">
                <span className="text-[3.4rem] leading-none font-extrabold tracking-tight text-white" style={grotesk}>
                  {formatAmount(planPrice(tier.id).amount)}
                </span>
                <span className="text-xl text-white/75" style={condensed}>
                  /month
                </span>
              </div>

              <div className="h-px bg-white/15" />

              <ul className="flex flex-col gap-4 pt-6 pb-8 flex-1">
                {tier.spotlight && (
                  <li className="flex items-center gap-3.5 text-[1.22rem] leading-tight font-semibold text-white" style={condensed}>
                    <CoinDot color={tier.accent} />
                    {tier.spotlight}
                  </li>
                )}
                {tier.features.map((feature, i) => (
                  <li key={feature} className="flex items-center gap-3.5 text-[1.22rem] leading-tight text-white/80" style={condensed}>
                    {tier.discordLast && i === tier.features.length - 1 ? <DiscordDot color={tier.accent} /> : <CheckDot color={tier.accent} />}
                    {feature}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => void join(tier.id)}
                className={`w-full h-[4.25rem] rounded-[4px] text-xl font-semibold uppercase tracking-[0.16em] transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[oklch(0.62_0.22_292)] ${
                  tier.glow
                    ? "border border-[#a9c4f5]/80 bg-[#070a12] text-[#a9c4f5] shadow-[0_0_18px_rgba(120,165,255,0.22)] hover:bg-[#a9c4f5]/12 hover:shadow-[0_0_26px_rgba(120,165,255,0.4)]"
                    : "border border-white/20 bg-[#08090c] hover:border-white/45 hover:bg-white/[0.06]"
                }`}
                style={{ ...condensed, color: tier.glow ? undefined : tier.accent === ICE ? ICE : "#ffffff" }}
              >
                {currentPlan === tier.id ? "Your plan" : tier.cta}
              </button>
            </div>
          ))}
        </div>

        <p className="text-center text-xs text-white/30 mt-8 sm:mt-10">
          Sales are final. Cancel anytime from your account page; your plan runs to the end of the paid month.
        </p>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
    </section>
  );
}
