/* Plans and items for the Edge Functions. Same shape and helpers as shared/catalog.ts (client side).
   Functions deploy from supabase/functions/ only, so they read catalog.json, a byte-for-byte copy of
   shared/catalog.json made by `pnpm sync:catalog`. Edit shared/catalog.json, never catalog.json here. */

import catalogJson from "./catalog.json" with { type: "json" };

export interface Plan {
  id: string;
  name: string;
  tagline: string;
  amount: number;
  interval: "month" | "year";
  lookup_key: string | null;
  tax_code: string | null;
  visible: boolean;
  order: number;
  badge: string | null;
  highlight: boolean;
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
  grants: string[];
  access_days: number | null;
}

export interface Catalog {
  version: string;
  currency: string;
  plans: Plan[];
  items: Item[];
}

export const CATALOG = catalogJson as unknown as Catalog;
export const CATALOG_VERSION: string = CATALOG.version;
export const PLANS: Plan[] = [...CATALOG.plans].sort((a, b) => a.order - b.order);

const byId = new Map(PLANS.map((p) => [p.id, p]));

export const findPlan = (id: string | null | undefined): Plan | undefined => (id ? byId.get(id) : undefined);
export const isPaid = (id: string | null | undefined) => (findPlan(id)?.amount ?? 0) > 0;
export const rank = (id: string | null | undefined) => findPlan(id)?.amount ?? 0;
export const planByLookupKey = (key: string | null | undefined): Plan | undefined =>
  key ? PLANS.find((p) => p.lookup_key === key) : undefined;
/** The next lower paid plan, used for "step down" offers when cancelling. */
export const stepDownFrom = (id: string): Plan | undefined =>
  PLANS.filter((p) => p.amount > 0 && p.amount < rank(id)).sort((a, b) => b.amount - a.amount)[0];
/** The zero-price plan a cancelled subscription falls back to (first visible free plan). */
export const defaultFreePlan = (): Plan | undefined => PLANS.find((p) => p.visible && p.amount === 0);
export const findItem = (id: string | null | undefined): Item | undefined => (id ? CATALOG.items.find((i) => i.id === id) : undefined);

export function formatAmount(cents: number, currency: string = CATALOG.currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
