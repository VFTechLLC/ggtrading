/* GG Trading's portal skin and data wiring. This file plus client/src/index.css are the site-specific part;
   everything under portal/core, portal/components and portal/pages is generic and reusable as-is.
   A new site writes its own file like this one (brand, routes, skin classes, tier accents, backend). */

import Turnstile from "@/components/Turnstile";
import { supabase } from "@/lib/supabase";
import { TERMS_VERSION } from "@/lib/terms";
import { supabasePortalData } from "../core/data";
import type { PortalConfig } from "./types";

const violet = "bg-[oklch(0.48_0.26_292)] hover:bg-[oklch(0.55_0.26_292)] text-white font-semibold";
const white = "border-white/20 bg-white/5 hover:bg-white/10 text-white";
const eliteBlue = "border-[oklch(0.50_0.22_258)/50%] bg-[oklch(0.50_0.22_258)/10%] hover:bg-[oklch(0.50_0.22_258)/20%] text-[oklch(0.80_0.15_258)]";

export const ggTradingPortal: PortalConfig = {
  site: {
    name: "GG Trading",
    shortName: "GG Trading",
    accountPath: "/account",
    pricingPath: "/#pricing",
    termsPath: "/terms",
    supportEmail: "contact@ggtrading.io",
    storagePrefix: "gg-",
  },
  auth: { password: true, google: true, turnstile: true },
  terms: { version: TERMS_VERSION },
  skin: {
    dialog: "bg-[oklch(0.10_0.04_265)] border-white/10 text-white",
    heading: { fontFamily: "'Space Grotesk', sans-serif" },
    primaryButton: `${violet} font-semibold`,
    ghostButton: "text-white/70 hover:text-white hover:bg-white/5",
    outlineButton: white,
    googleButton: "bg-white text-[oklch(0.15_0.03_265)] hover:bg-white/90 font-semibold gap-2",
    link: "text-[oklch(0.75_0.15_292)] hover:text-white underline",
    muted: "text-white/60",
    panel: "gg-panel",
    panelFeatured: "bg-[oklch(0.13_0.05_292)] border-2 border-[oklch(0.48_0.26_292)/60%] rounded-xl shadow-[0_0_40px_oklch(0.48_0.26_292/20%)]",
    successPanel: "gg-panel-green border border-[oklch(0.68_0.19_162)/30%] text-white",
    warningPanel: "gg-panel-red border border-[oklch(0.60_0.24_22)/40%] text-white",
    badge: "bg-[oklch(0.48_0.26_292)] text-white",
    // Tier accents by catalog plan id; any plan not listed uses `default` (violet).
    tier: {
      free: { cta: white, check: "text-[oklch(0.68_0.19_162)]", chip: "bg-white/15 text-white" },
      pro: { cta: `${violet} font-bold cta-pulse`, check: "text-[oklch(0.62_0.22_292)]", chip: "bg-[oklch(0.48_0.26_292)/25%] text-[oklch(0.80_0.15_292)]" },
      elite: { cta: eliteBlue, check: "text-[oklch(0.65_0.18_258)]", chip: "bg-[oklch(0.50_0.22_258)/25%] text-[oklch(0.80_0.15_258)]", panel: "gg-panel-blue" },
      eliteplus: { cta: `${violet} font-bold`, check: "text-[oklch(0.62_0.22_292)]", chip: "bg-[oklch(0.48_0.26_292)] text-white" },
      default: { cta: violet, check: "text-[oklch(0.62_0.22_292)]", chip: "bg-[oklch(0.48_0.26_292)/25%] text-[oklch(0.80_0.15_292)]" },
    },
  },
  Captcha: Turnstile,
  data: supabasePortalData(supabase, {
    checkout: "billing-checkout",
    changePlan: "billing-change-plan",
    resume: "billing-resume",
    cancel: "billing-cancel",
    billingPortal: "billing-portal",
    membership: "membership",
  }),
  welcomeSteps: [
    { label: "Connect Discord", href: "https://discord.gg", external: true },
    { label: "Open the library", href: "/streams" },
    { label: "See your billing history", href: "/account" },
  ],
};
