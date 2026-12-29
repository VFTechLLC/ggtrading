/* Typed access to shared/catalog.json, the one place plans and products are set.
   Every screen, dialog, email and Edge Function reads plans from here, never by typing a plan id.
   The schema is what the admin portal will edit later, first as this file and then as rows. */

import raw from "./catalog.json";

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
  highlight: boolean;
  cta: string;
  /** The headline perk; it is also features[0]. */
  spotlight?: boolean;
  /** Ids of extra agreements (a waiver) a member must accept, on top of the Terms, before buying or switching to this plan. */
  agreements?: string[];
  features: string[];
}

/** An extra agreement some plans need. Its text is site content (client/src/lib/agreements.ts); bump `version` when the text changes. */
export interface Agreement {
  id: string;
  title: string;
  version: string;
  /** "typed-name": the member reads the whole text, ticks its clause boxes and types their full legal name to sign;
      the name is saved with the acceptance. Without it, one tick box is the acceptance. */
  signature?: "typed-name";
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
  agreements?: Agreement[];
  items: Item[];
}

export const CATALOG: Catalog = raw as unknown as Catalog;
export const CATALOG_VERSION = CATALOG.version;
export const CURRENCY = CATALOG.currency;

/** All plans, sorted by `order`. */
export const PLANS: Plan[] = [...CATALOG.plans].sort((a, b) => a.order - b.order);
/** Plans shown on the pricing page and in every upgrade, switch and step-down list. A plan with `visible: false`
    is hidden: it is offered nowhere and is bought only from its private link (/join/<id>). */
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
/** The next lower paid plan, used for the "step down" offer when cancelling. Hidden plans are never offered. */
export const stepDownFrom = (id: string): Plan | undefined =>
  PLANS.filter((p) => p.visible && p.amount > 0 && p.amount < rank(id)).sort((a, b) => b.amount - a.amount)[0];
export const findAgreement = (id: string | null | undefined): Agreement | undefined =>
  id ? (CATALOG.agreements ?? []).find((a) => a.id === id) : undefined;
/** The extra agreements a plan needs before purchase (empty for most plans). */
export const agreementsFor = (id: string | null | undefined): Agreement[] =>
  (findPlan(id)?.agreements ?? []).map((a) => findAgreement(a)).filter((a): a is Agreement => !!a);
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
