/* GG Trading's portal skin and data wiring. This file plus client/src/index.css are the site-specific part;
   everything under portal/core, portal/components and portal/pages is generic and reusable as-is.
   A new site writes its own file like this one (brand, routes, skin classes, tier accents, backend). */

import Turnstile from "@/components/Turnstile";
import { supabase } from "@/lib/supabase";
import { TERMS_VERSION } from "@/lib/terms";
import { supabasePortalData } from "../core/data";
import type { PortalConfig } from "./types";

// Black / silver / ice, from the 2026-12 pricing design. These are the only colours in this file; the plans
// themselves (names, prices, features) come from shared/catalog.json.
const silver = "border border-white/20 bg-[#08090c] text-white hover:border-white/45 hover:bg-white/[0.06]";
const iceGlow =
  "border border-[#a9c4f5]/80 bg-[#070a12] text-[#a9c4f5] shadow-[0_0_18px_rgba(120,165,255,0.22)] hover:bg-[#a9c4f5]/[0.12] hover:shadow-[0_0_26px_rgba(120,165,255,0.4)]";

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
    dialog: "bg-[#0b0c10] border-white/20 text-white",
    // Anton's "l" and "I" look alike ("Join" reads as "Joln"), so dialog and page headings use Barlow Condensed.
    heading: { fontFamily: "'Barlow Condensed', 'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.02em" },
    primaryButton: `${iceGlow} font-semibold uppercase tracking-[0.08em]`,
    ghostButton: "text-white/60 hover:text-white hover:bg-white/5",
    outlineButton: `${silver} font-semibold`,
    googleButton: "bg-white text-[#06070a] hover:bg-white/90 font-semibold gap-2",
    link: "text-[#a9c4f5] hover:text-white underline",
    muted: "text-white/60",
    // Portal-only panels in the pricing design's black / hairline / ice look (client/src/index.css). The site's own
    // gg-panel / gg-panel-blue / gg-panel-green cards elsewhere are left as they are.
    panel: "gg-portal-panel",
    panelFeatured: "gg-portal-panel-ice",
    successPanel: "gg-portal-panel-green text-white",
    warningPanel: "gg-portal-panel-red text-white",
    badge: "bg-[#a9c4f5] text-[#06070a]",
    // Tier accents by catalog plan id; any plan not listed uses `default` (silver).
    tier: {
      free: { cta: `${silver} text-white`, check: "text-[#b9bcc4]", chip: "bg-white/15 text-white" },
      pro: { cta: `${silver} text-[#a9c4f5]`, check: "text-[#a9c4f5]", chip: "bg-[#a9c4f5]/20 text-[#a9c4f5]" },
      elite: { cta: `${silver} text-white`, check: "text-[#b9bcc4]", chip: "bg-[#b9bcc4]/20 text-[#d9dbe0]" },
      eliteplus: { cta: iceGlow, check: "text-[#a9c4f5]", chip: "bg-[#a9c4f5]/20 text-[#a9c4f5]", panel: "gg-portal-panel-ice" },
      default: { cta: `${silver} text-white`, check: "text-[#b9bcc4]", chip: "bg-white/15 text-white" },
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
