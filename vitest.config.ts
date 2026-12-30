// Unit tests for the catalog and the portal kit's pure logic (no browser, no Supabase).
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(import.meta.dirname, "client", "src") },
      { find: "@shared", replacement: path.resolve(import.meta.dirname, "shared") },
      // The Edge Functions import supabase-js by its Deno specifier; the billing simulation swaps in an in-memory one.
      { find: /^npm:@supabase\/supabase-js@2$/, replacement: path.resolve(import.meta.dirname, "tests", "billing", "fakeSupabase.ts") },
    ],
  },
  test: {
    environment: "node",
    include: ["shared/**/*.test.ts", "client/src/portal/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
