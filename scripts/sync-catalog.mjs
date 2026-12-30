#!/usr/bin/env node
// Copies shared/catalog.json and shared/catalog.ts to supabase/functions/_shared/, because `supabase functions deploy`
// uploads only supabase/functions/ and the functions can't import from shared/. Both are copied byte for byte, so the
// site and the functions always read the same plans through the same helpers.
// Edit shared/catalog.json and shared/catalog.ts only. Never edit the copies.
//
//   node scripts/sync-catalog.mjs          copy
//   node scripts/sync-catalog.mjs --check  exit 1 when a copy is out of date (CI / tests)
import { readFileSync, writeFileSync } from "node:fs";

const check = process.argv.includes("--check");
let stale = 0;

for (const name of ["catalog.json", "catalog.ts"]) {
  const source = readFileSync(new URL(`../shared/${name}`, import.meta.url), "utf8");
  const to = new URL(`../supabase/functions/_shared/${name}`, import.meta.url);
  let current = "";
  try {
    current = readFileSync(to, "utf8");
  } catch {
    // missing: first sync
  }
  if (current === source) continue;
  stale++;
  if (check) console.error(`supabase/functions/_shared/${name} is out of date. Run: pnpm sync:catalog`);
  else {
    writeFileSync(to, source);
    console.log(`${name} copied to supabase/functions/_shared/${name}`);
  }
}

if (!stale) console.log("catalog copies are up to date");
if (check && stale) process.exit(1);
