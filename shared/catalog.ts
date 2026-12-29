/* Typed access to shared/catalog.json, the one place plans and products are set.
   Every screen, dialog, email and Edge Function reads plans from here, never by typing a plan id.
   The schema is what the admin portal will edit later, first as this file and then as rows. */

import raw from "./catalog.json";

export type PlanIcon = "bars" | "trend" | "shield-star" | "crown";

export interface Plan {
  id: string;
  name: string;
  tagline: string;
  /** Cents. 0 means a free plan. */
  amount: number;
  interval: "month" | "year";
  /** Stripe Price lookup key; null for free plans. */
  lookup_key: string | null;
  tax_code: string | null;
  visible: boolean;
  order: number;
  badge: string | null;
  /** The featured plan: bright outline and filled button on its card. */
  highlight: boolean;
  /** Card look, as named tokens the site's skin draws. All optional, so a plain catalog still renders. */
  icon?: PlanIcon | null;
  /** Tint of the icon and checks: "soft" or "bright". */
  accent?: "soft" | "bright" | null;
  /** The piece that sits on top of the card. */
  ornament?: "coin" | "diamond" | null;
  /** The headline perk, shown first on the card with a coin instead of a check. */
  spotlight?: string | null;
  cta: string;
  features: string[];
}

export interface Item {
  id: string;
  name: string;
  description: string;
  amount: number;
  currency: string;
  lookup_key: string;
  tax_code: string | null;
  visible: boolean;
  order: number;
  /** Feature flags this purchase unlocks (used once the module registry lands). */
  grants: string[];
  /** Days of access after purchase; null means while the account exists. */
  access_days: number | null;
}

export interface Catalog {
  version: string;
  currency: string;
  plans: Plan[];
  items: Item[];
}

export const CATALOG: Catalog = raw as unknown as Catalog;
export const CATALOG_VERSION = CATALOG.version;
export const CURRENCY = CATALOG.currency;

/** All plans, sorted by `order`. */
export const PLANS: Plan[] = [...CATALOG.plans].sort((a, b) => a.order - b.order);
/** Plans shown on the pricing page. */
export const visiblePlans = () => PLANS.filter((p) => p.visible);
/** One-time products shown in the shop. */
export const visibleItems = () => [...CATALOG.items].sort((a, b) => a.order - b.order).filter((i) => i.visible);

const byId = new Map(PLANS.map((p) => [p.id, p]));

/** The plan, or undefined when an id isn't in the catalog (for example a plan that was removed). */
export const findPlan = (id: string | null | undefined): Plan | undefined => (id ? byId.get(id) : undefined);
/** The plan; throws when the id is unknown (only for places that already validated the id). */
export const plan = (id: string): Plan => {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown plan "${id}" (not in shared/catalog.json)`);
  return p;
};
export const isPaid = (id: string) => (findPlan(id)?.amount ?? 0) > 0;
export const rank = (id: string) => findPlan(id)?.amount ?? 0;
/** The zero-price plan to fall back to (the first visible one), or undefined. */
export const defaultFreePlan = () => visiblePlans().find((p) => p.amount === 0);
/** The next lower paid plan, used for the "step down" offer when cancelling. */
export const stepDownFrom = (id: string): Plan | undefined =>
  PLANS.filter((p) => p.amount > 0 && p.amount < rank(id)).sort((a, b) => b.amount - a.amount)[0];
export const planByLookupKey = (key: string | null | undefined): Plan | undefined =>
  key ? PLANS.find((p) => p.lookup_key === key) : undefined;
export const item = (id: string): Item | undefined => CATALOG.items.find((i) => i.id === id);

/** 4900 -> "$49", 4950 -> "$49.50". */
export function formatAmount(cents: number, currency = CURRENCY) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
