# GG Trading customer portal

Documentation for the customer portal: the first site-specific prototype of the VF Tech customer portal that will later be reused across sites. Start here.

| Document | What it covers |
|---|---|
| [SPEC.md](SPEC.md) | The master specification: plan state, the one catalog, one-time items, entry flows (sign-up, sign-in, Checkout resume), plan changes with prorated upgrades and period-end downgrades, `/account` states, backend contracts, the migration, reconciliation, and the acceptance tests T-1 to T-22 |
| [EXECUTION.md](EXECUTION.md) | What was built, where every piece lives, decisions made during the build, what Kevin has to deploy, and the test checklist |
| [TERMS-OF-SERVICE-PROTOTYPE.md](TERMS-OF-SERVICE-PROTOTYPE.md) | Draft Terms of Service for day-trading subscription services, with research notes and open questions for review |
| [CONCEPTS.md](CONCEPTS.md) | The concept descriptions the design was chosen from |
| `mockups/` | Concept mockups (A, B and the hybrid) |
| `diagrams/` | Flow diagrams (Mermaid sources and PNGs) |

## How the portal is laid out

The reusable kit is `client/src/portal/`. It knows nothing about GG Trading: brand text, routes, colours and tier accents come from a `PortalConfig` skin (`client/src/portal/config/ggTrading.ts`), and all data goes through a `PortalData` adapter (`supabasePortalData` today; a CRM adapter later). The site itself keeps only thin wiring: `contexts/AuthContext.tsx`, `components/Navbar.tsx`, `components/PricingSection.tsx`, `pages/Account.tsx`.

Plans, prices, features and one-time products live in one file, `shared/catalog.json`. The pricing cards, the auth dialog, the plan dialogs, the account page, the emails, the Stripe sync and the Edge Functions all read it. To add or change a plan: edit the catalog, bump `version`, run `pnpm sync:catalog`, and run `node scripts/stripe-sync.mjs --key-file <key> --apply`. No code change.

## Commands

```bash
pnpm check        # TypeScript
pnpm test         # catalog + plan-button unit tests (vitest)
pnpm sync:catalog # copy shared/catalog.json for the Edge Functions (--check to only compare)
pnpm build        # production build
```

Edge Functions are type-checked with Deno: `cd supabase/functions && deno check */index.ts`.
