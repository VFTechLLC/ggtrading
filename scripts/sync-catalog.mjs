#!/usr/bin/env node
// Copies shared/catalog.json to supabase/functions/_shared/catalog.json, because `supabase functions deploy`
// uploads only supabase/functions/ and the functions can't import from shared/.
// Edit shared/catalog.json only. Never edit the copy.
//
//   node scripts/sync-catalog.mjs          copy
//   node scripts/sync-catalog.mjs --check  exit 1 when the copy is out of date (CI / tests)
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const from = new URL("../shared/catalog.json", import.meta.url);
const to = new URL("../supabase/functions/_shared/catalog.json", import.meta.url);
const check = process.argv.includes("--check");

const source = readFileSync(from, "utf8");
let current = "";
try {
  current = readFileSync(to, "utf8");
} catch {
  // missing: first sync
}

if (current === source) {
  console.log("catalog copy is up to date");
  process.exit(0);
}
if (check) {
  console.error("supabase/functions/_shared/catalog.json is out of date. Run: pnpm sync:catalog");
  process.exit(1);
}
try {
  readFileSync(to);
  // keep git history readable: only overwrite when the content differs
  writeFileSync(to, source);
} catch {
  copyFileSync(from, to);
}
const version = JSON.parse(source).version;
console.log(`catalog ${version} copied to supabase/functions/_shared/catalog.json`);
