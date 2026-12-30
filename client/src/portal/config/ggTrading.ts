/* GG Trading's portal skin and data wiring. This file plus client/src/index.css are the site-specific part;
   everything under portal/core, portal/components and portal/pages is generic and reusable as-is.
   A new site writes its own file like this one (brand, routes, skin classes, tier accents, backend). */

import Turnstile from "@/components/Turnstile";
import { AGREEMENT_TEXT, SIGNATURE_STATEMENT } from "@/lib/agreements";
import { supabase } from "@/lib/supabase";
import { TERMS_INCLUDING, TERMS_VERSION } from "@/lib/terms";
import { supabasePortalData } from "../core/data";
import type { PortalConfig } from "./types";

// Near-black with violet hairlines and a solid violet featured button, from the 2026-12 pricing design on main
// (PricingSection.tsx). These are the only colours in this file; the plans themselves (names, prices, features)
// come from shared/catalog.json.
const outline = "border border-[#8b5cf6]/30 bg-[#0a0a1a] text-white hover:border-[#a070ff]/70 hover:bg-[#8b5cf6]/10";
const solid =
  "bg-[#7c4dff] text-white shadow-[0_0_20px_rgba(139,92,246,0.35)] hover:bg-[#8f66ff] hover:shadow-[0_0_28px_rgba(139,92,246,0.55)]";

export const ggTradingPortal: PortalConfig = {
  site: {
    name: "GG Trading",
    shortName: "GG Trading",
    accountPath: "/account",
    pricingPath: "/#pricing",
    termsPath: "/terms",
    joinPath: "/join",
    agreementsPath: "/agreements",
    supportEmail: "contact@ggtrading.io",
    storagePrefix: "gg-",
  },
  agreements: { text: AGREEMENT_TEXT, signatureStatement: SIGNATURE_STATEMENT },
  auth: { password: true, google: true, turnstile: true },
  terms: { version: TERMS_VERSION, including: TERMS_INCLUDING, signature: "typed-name" },
  skin: {
    dialog: "bg-[#0d0c1f] border-[#8b5cf6]/30 text-white",
    heading: { fontFamily: "'Space Grotesk', sans-serif" },
    primaryButton: `${solid} font-bold uppercase tracking-[0.08em]`,
    ghostButton: "text-white/60 hover:text-white hover:bg-white/5",
    outlineButton: `${outline} font-semibold`,
    googleButton: "bg-white text-[#0d0c1f] hover:bg-white/90 font-semibold gap-2",
    link: "text-[#b7a3ff] hover:text-white underline",
    muted: "text-white/60",
    // Portal-only panels in the pricing design's look (client/src/index.css). The site's own gg-panel /
    // gg-panel-blue / gg-panel-green cards elsewhere are left as they are.
    panel: "gg-portal-panel",
    panelFeatured: "gg-portal-panel-featured",
    successPanel: "gg-portal-panel-green text-white",
    warningPanel: "gg-portal-panel-red text-white",
    badge: "bg-[#7c4dff] text-white",
    // Tier accents by catalog plan id; any plan not listed uses `default` (silver).
    tier: {
      free: { cta: `${outline} text-white`, check: "text-[#c9c2e6]", chip: "bg-white/15 text-white" },
      pro: { cta: `${outline} text-[#b7a3ff]`, check: "text-[#b7a3ff]", chip: "bg-[#8b5cf6]/25 text-[#cdbcff]" },
      elite: { cta: `${outline} text-white`, check: "text-[#c9c2e6]", chip: "bg-[#c9c2e6]/20 text-[#e4def5]" },
      eliteplus: { cta: solid, check: "text-[#b7a3ff]", chip: "bg-[#7c4dff]/40 text-[#e0d4ff]", panel: "gg-portal-panel-featured" },
      default: { cta: `${outline} text-white`, check: "text-[#c9c2e6]", chip: "bg-white/15 text-white" },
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
