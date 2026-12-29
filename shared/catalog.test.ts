import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG, PLANS, planByLookupKey, stepDownFrom } from "./catalog";

describe("catalog", () => {
  it("has unique ids, orders and lookup keys", () => {
    expect(new Set(PLANS.map((p) => p.id)).size).toBe(PLANS.length);
    expect(new Set(PLANS.map((p) => p.order)).size).toBe(PLANS.length);
    const keys = PLANS.map((p) => p.lookup_key).filter(Boolean);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("has a lookup key exactly when the plan costs something", () => {
    for (const p of PLANS) expect(!!p.lookup_key, p.id).toBe(p.amount > 0);
  });

  it("has no two paid plans at the same price, so upgrades and downgrades are never ambiguous", () => {
    const paid = PLANS.filter((p) => p.amount > 0).map((p) => p.amount);
    expect(new Set(paid).size).toBe(paid.length);
  });

  it("uses only card tokens the skin can draw, and features one plan at most", () => {
    for (const p of PLANS) {
      if (p.icon) expect(["bars", "trend", "shield-star", "crown"], p.id).toContain(p.icon);
      if (p.accent) expect(["soft", "bright"], p.id).toContain(p.accent);
      if (p.ornament) expect(["coin", "diamond"], p.id).toContain(p.ornament);
    }
    expect(PLANS.filter((p) => p.visible && p.highlight).length).toBeLessThanOrEqual(1);
  });

  it("has at most one visible zero-price plan", () => {
    expect(PLANS.filter((p) => p.visible && p.amount === 0).length).toBeLessThanOrEqual(1);
  });

  it("resolves plans from Stripe lookup keys and step-down offers", () => {
    for (const p of PLANS.filter((x) => x.lookup_key)) expect(planByLookupKey(p.lookup_key)?.id).toBe(p.id);
    const top = [...PLANS].sort((a, b) => b.amount - a.amount)[0]!;
    if (top.amount > 0) expect(stepDownFrom(top.id)?.amount ?? 0).toBeLessThan(top.amount);
  });
});

describe("edge function copy", () => {
  it("matches shared/catalog.json byte for byte (run `pnpm sync:catalog`)", () => {
    const canonical = readFileSync(new URL("./catalog.json", import.meta.url), "utf8");
    const copy = readFileSync(new URL("../supabase/functions/_shared/catalog.json", import.meta.url), "utf8");
    expect(copy).toBe(canonical);
    expect(CATALOG.version).toBeTruthy();
  });
});
