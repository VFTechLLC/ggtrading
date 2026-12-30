import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agreementsFor, CATALOG, PLANS, planByLookupKey, stepDownFrom, visiblePlans } from "./catalog";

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

  it("has at most one visible zero-price plan", () => {
    expect(PLANS.filter((p) => p.visible && p.amount === 0).length).toBeLessThanOrEqual(1);
  });

  it("resolves plans from Stripe lookup keys and step-down offers", () => {
    for (const p of PLANS.filter((x) => x.lookup_key)) expect(planByLookupKey(p.lookup_key)?.id).toBe(p.id);
    const top = [...PLANS].sort((a, b) => b.amount - a.amount)[0]!;
    if (top.amount > 0) expect(stepDownFrom(top.id)?.amount ?? 0).toBeLessThan(top.amount);
  });
});

describe("hidden plans and agreements", () => {
  it("keeps a hidden plan out of the pricing list and out of every step-down offer", () => {
    const hidden = PLANS.filter((p) => !p.visible).map((p) => p.id);
    expect(hidden).toContain("custom-training");
    expect(visiblePlans().map((p) => p.id)).not.toContain("custom-training");
    for (const p of PLANS) expect(hidden, `step-down from ${p.id}`).not.toContain(stepDownFrom(p.id)?.id);
  });

  it("defines every agreement a plan lists, once, with a version", () => {
    const defined = CATALOG.agreements ?? [];
    expect(new Set(defined.map((a) => a.id)).size).toBe(defined.length);
    for (const a of defined) expect(a.version, a.id).toBeTruthy();
    for (const p of PLANS) expect(agreementsFor(p.id).length, p.id).toBe(p.agreements?.length ?? 0);
    expect(agreementsFor("custom-training").map((a) => a.id)).toEqual(["custom-training-waiver"]);
  });

  it("has the text for every agreement", async () => {
    const { AGREEMENT_TEXT } = await import("../client/src/lib/agreements");
    for (const a of CATALOG.agreements ?? []) expect(AGREEMENT_TEXT[a.id]?.length, a.id).toBeGreaterThan(0);
  });

  it("has clause boxes and no unfilled blanks in an agreement signed with a typed name", async () => {
    const { AGREEMENT_TEXT, SIGNATURE_STATEMENT } = await import("../client/src/lib/agreements");
    expect(SIGNATURE_STATEMENT).toBeTruthy();
    const signedOnes = (CATALOG.agreements ?? []).filter((a) => a.signature === "typed-name");
    expect(signedOnes.map((a) => a.id)).toContain("custom-training-waiver");
    for (const a of signedOnes) {
      const sections = AGREEMENT_TEXT[a.id];
      expect(sections.some((s) => s.ack), a.id).toBe(true);
      expect(sections.some((s) => s.emphasis), a.id).toBe(true);
      expect(new Set(sections.map((s) => s.title)).size, a.id).toBe(sections.length);
      for (const s of sections) expect(`${s.title} ${s.body} ${s.ack ?? ""}`, s.title).not.toMatch(/\[[A-Z ()]+\]|placeholder/i);
      expect(a.version, a.id).not.toMatch(/placeholder/i);
    }
  });
});

describe("edge function copies", () => {
  it("match shared/catalog.json and shared/catalog.ts byte for byte (run `pnpm sync:catalog`)", () => {
    for (const name of ["catalog.json", "catalog.ts"]) {
      const canonical = readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
      const copy = readFileSync(new URL(`../supabase/functions/_shared/${name}`, import.meta.url), "utf8");
      expect(copy, name).toBe(canonical);
    }
    expect(CATALOG.version).toBeTruthy();
  });
});

describe("terms of service", () => {
  it("has a real version, emphasised risk and liability sections, and no unfilled blanks", async () => {
    const { TERMS_SECTIONS, TERMS_VERSION, TERMS_INCLUDING } = await import("../client/src/lib/terms");
    expect(TERMS_VERSION).not.toMatch(/placeholder/i);
    expect(TERMS_INCLUDING).toBeTruthy();
    expect(new Set(TERMS_SECTIONS.map((s) => s.title)).size).toBe(TERMS_SECTIONS.length);
    for (const title of ["4. RISK DISCLOSURE", "6. YOUR DECISIONS, ASSUMPTION OF RISK AND RELEASE", "17. DISCLAIMERS", "18. LIMITATION OF LIABILITY", "21. JURY TRIAL AND CLASS ACTION WAIVER"]) {
      expect(TERMS_SECTIONS.find((s) => s.title === title)?.emphasis, title).toBe(true);
    }
    for (const s of TERMS_SECTIONS) expect(`${s.title} ${s.body}`, s.title).not.toMatch(/\[[A-Za-z ,;:()]+\]|placeholder/i);
  });
});
