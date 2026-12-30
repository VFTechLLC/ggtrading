# Customer portal: execution status

Branch `feature/customer-portal`, rebased onto `main` (2026-12-28, after the owner's four-tier pricing PRs #11 and #12). `main` auto-deploys, so this work stays on the branch until Kevin reviews and merges (PR #13).

## Where things stand

| Area | Status | Notes |
|---|---|---|
| Master spec | Done | [SPEC.md](SPEC.md) |
| Prototype Terms | Done, needs review | [TERMS-OF-SERVICE-PROTOTYPE.md](TERMS-OF-SERVICE-PROTOTYPE.md); open legal questions listed there |
| One catalog (`shared/catalog.json`) | Built | Drives pricing, dialogs, portal, emails, Stripe sync, Edge Functions |
| Backend functions | Built, type-checked (Deno) | Not yet deployed; see "Deploy" below |
| Migration | Written | `supabase/migrations/20261228180000_plan_changes.sql`; not yet applied. Run it after `20261228000000_four_tiers.sql` (main); it drops that file's plan CHECK constraints, because plan ids are validated against the catalog, not a database list |
| Customer portal kit | Built | `client/src/portal/` |
| Site wiring (Navbar, pricing, account) | Built | |
| Type check, unit tests, build | Pass | `pnpm check`, `pnpm test` (14 tests), `pnpm build` |
| Browser smoke test | Pass (signed-out, after the rebase) | Four pricing cards from the catalog, sign-up dialog with plan, `/account` sign-in panel |
| Stripe end-to-end (T-1 to T-22) | **To run** | Needs the deploy below and Stripe test mode |

## Decisions made during the build

These extend the spec; change any of them if you disagree.

| # | Decision | Why |
|---|---|---|
| 1 | `plan_events` gets a `ref` column (unique) holding the Stripe object id | Makes the webhook idempotent: the same event applied twice writes one row. Members can read their own events (RLS); only the service role writes |
| 2 | The daily reconcile job is only scheduled if pg_cron, pg_net and the `RECONCILE_TOKEN` vault secret all exist; otherwise the migration still applies and prints a notice | The migration can never fail on a project where those aren't enabled yet; `supabase/scripts/schedule-reconcile.sql` runs it afterwards |
| 3 | `billing-change-plan` confirm carries `expectedChargeCents` (the preview the member saw) | Lets the server detect a moved amount without trusting a client-side total |
| 4 | Moving to a free plan is `billing-cancel { stepDownTo }`, not `billing-change-plan` | One code path for "keep it until the month ends, then switch to something cheaper" |
| 5 | `membership` refuses to overwrite a live paid plan with Free | A paid member cancels or steps down first; prevents losing a subscription by clicking Free |
| 6 | Reconcile also re-reads every Stripe customer in `billing_customers` | Catches a paid Checkout whose `checkout.session.completed` never arrived (the spec's "within a day") |
| 7 | The portal kit never talks to Supabase directly: it calls a `PortalData` adapter | This is the CRM plug-in point. A CRM implementation of `PortalData` (contacts, plan state, invoices) swaps in without touching any screen |
| 8 | The skin is a `PortalConfig` (brand, routes, CSS classes, per-tier accents, captcha component) | A second site writes its own `config/<site>.ts`; the kit files are reused unchanged |
| 9 | Cancel reasons are coded (`too-expensive`, `not-using`, `missing-features`, `other:<text>`) | Stable values in the database for reporting and the CRM |
| 10 | A paid plan saved with no subscription shows `pending` for 7 days or while an intent is held, then falls back to `none` | Matches spec §2; no cleanup job needed for abandoned sign-ups |
| 11 | The catalog carries the owner's four tiers: Basic (`free`, $0), Pro (`pro`, $79), Elite (`elite`, $149), Elite Plus (`eliteplus`, $399), with their feature lists and CTA text; the headline perk is `features[0]` with `spotlight: true` | One file for everything the cards, checkout, emails and portal show; prices are never typed in a component |
| 12 | The pricing design from `main` (near-black, violet accents, Space Grotesk) is kept as the GG skin, but it renders `visiblePlans()`. Only the look (icon, accent, coin/diamond ornament, glow, Discord mark) stays per plan id in a small `looks` map in `PricingSection.tsx`; an unlisted plan gets the default look | The owner's design, driven by the catalog |
| 13 | The plan CHECK constraints from `20261228000000_four_tiers.sql` are dropped again by our migration (renamed `20261228180000_plan_changes.sql` so it runs after) | Plan ids are validated against the catalog; a new tier must not need a migration |

## File map

### Catalog and tooling

| File | What it does |
|---|---|
| `shared/catalog.json` | **The one source** for plans, prices, copy, features and one-time items (`items: []` today) |
| `shared/catalog.ts` | Typed loader and helpers (`PLANS`, `visiblePlans`, `findPlan`, `rank`, `stepDownFrom`, `formatAmount`); no plan id is named outside it and the tests |
| `shared/catalog.test.ts` | Unique ids/orders/keys, a lookup key exactly when paid, no equal prices, and the Edge Function copy matches byte for byte |
| `scripts/sync-catalog.mjs` | Copies the catalog for the Edge Functions (`pnpm sync:catalog`, `--check`) |
| `scripts/stripe-sync.mjs` | Reads the catalog: products and prices per plan and item, Customer Portal settings |

### Backend (`supabase/`)

| File | What it does |
|---|---|
| `migrations/20261228180000_plan_changes.sql` | Drops the fixed plan lists, adds `plan_events`, `subscription_changes`, `billing_runs`, and the guarded daily cron job |
| `scripts/schedule-reconcile.sql` | Schedules the daily reconcile after the vault secret exists |
| `functions/_shared/catalog.ts`, `catalog.json` | Catalog for the functions (generated copy) |
| `functions/_shared/plans.ts` | Live subscription lookup, plan-event log, schedule/release helpers |
| `functions/billing-checkout/` | `{kind: "plan" \| "item", id, returnTo}` (old `{plan}` still accepted); subscription or one-time Checkout |
| `functions/billing-change-plan/` | `preview` / `confirm` (prorated upgrade, resets the billing date) and `schedule` (downgrade at period end) |
| `functions/billing-cancel/` | Cancel at period end with reason; optional `stepDownTo` |
| `functions/billing-resume/` | Undo a cancellation or a scheduled change |
| `functions/billing-reconcile/` | Daily safety net: re-reads Stripe, applies missed changes, alerts on undelivered webhooks |
| `functions/stripe-webhook/` | Re-reads every object, saves it, logs `plan_events`, handles schedules and one-time purchases |
| `functions/membership/` | Joins a zero-price plan (catalog-validated) |
| `functions/_shared/stripe.ts` | Stripe fetch helpers; typed `StripeApiError` for card declines |

### Client portal kit (`client/src/portal/`)

| File | What it does |
|---|---|
| `config/types.ts` | `PortalConfig` (skin) and `PortalData` (data boundary) |
| `config/ggTrading.ts` | GG Trading's brand, routes, CSS classes, tier accents, Turnstile, Supabase wiring |
| `core/data.ts` | `supabasePortalData`: the Supabase implementation of `PortalData` |
| `core/planState.ts` | `loadPlanState` (spec §2) and `planButtonFor` (§2.1) |
| `core/intent.ts` | The held plan across sign-up, Google redirect and email confirmation |
| `PortalProvider.tsx` | Auth state, resume after sign-in, Checkout return, dialogs, `useAuth()` / `usePortal()` |
| `components/PortalAuthDialog.tsx` | Sign-in / sign-up dialog with Terms, Google, Turnstile, check-email state |
| `components/PlanButton.tsx` | The state-aware plan button (the card itself is the site's `client/src/components/PricingCard.tsx`) |
| `components/PlanDialogs.tsx` | Upgrade (proration math), Downgrade, Cancel (keep / step down / continue, reasons) |
| `components/AccountMenu.tsx` | Header avatar, plan chip and menu |
| `pages/AccountPage.tsx` | `/account` for every state, plus billing history and account details |
| `core/planState.test.ts` | Unit tests of the button rules |

### Site wiring (thin)

`contexts/AuthContext.tsx` (wraps the provider with the GG config), `components/Navbar.tsx` (account menu), `components/PricingSection.tsx` (catalog cards), `pages/Account.tsx` (header + footer around the kit page), `components/HeroSection.tsx` (Free CTA uses the catalog's free plan). `components/AuthDialog.tsx`, `shared/prices.json`, `shared/prices.ts` and `PLAN_NAMES` are removed.

## Deploy (Kevin)

Nothing below has been run from here; the sandbox has no Supabase or Stripe credentials.

1. **Database.** `npx supabase link --project-ref gbiribpgeolhwfsduluy`, then `npx supabase db push` (or paste the migration in the SQL editor).
2. **Reconcile secret.** In the SQL editor: `select vault.create_secret('<random string>', 'RECONCILE_TOKEN');` then `npx supabase secrets set RECONCILE_TOKEN=<the same string>`. Enable the pg_cron and pg_net extensions (Database → Extensions), then run `supabase/scripts/schedule-reconcile.sql`. Without this the portal still works; only the daily safety net is off.
3. **Functions.** `npx supabase functions deploy` (deploys all; new: `billing-change-plan`, `billing-resume`, `billing-reconcile`). Confirm `STRIPE_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `BILLING_TEST_EMAILS` and `RESEND_*` are set. Optional: `ALERT_EMAIL` for reconcile alerts (defaults to `ADMIN_EMAIL`).
4. **Stripe.** Run `node scripts/stripe-sync.mjs --key-file <test key> --apply` once so the Customer Portal config says "Customers can switch plans: off" (the script sets it). In the Stripe webhook endpoint, enable `subscription_schedule.*` events.
5. **Supabase Auth.** Redirect URLs `https://ggtrading.io/account**`, `https://www.ggtrading.io/account**`, `http://localhost:3000/account**`; "Link identities with the same email" on.
6. **Merge** after testing; `main` deploys GitHub Pages.
7. **Terms.** Replace the prototype with the reviewed Terms and bump `TERMS_VERSION` in `client/src/lib/terms.ts` (and `terms.version` picks it up).

## Acceptance tests (Stripe test mode)

Run with `BILLING_TEST_EMAILS` covering the test addresses. Card 4242 4242 4242 4242 succeeds; 4000 0000 0000 0341 declines. Check the database after each: `subscriptions`, `plan_events`, `subscription_changes`.

- [ ] T-1 Join Pro by email, confirm, pay: `/account` welcome state, PRO chip
- [ ] T-2 Cancel on the Stripe page: "No charge…" message, Pro card says "Finish your Pro sign-up"
- [ ] T-3 Join Elite with Google: Checkout for Elite, no second sign-up
- [ ] T-4 Get Started Free: `profiles.plan = free`, Free card says "Current plan" and is outlined green
- [ ] T-5 Log in, no intent: lands on `/account`
- [ ] T-6 Signed in after clicking Elite while on Pro: upgrade dialog, no Checkout
- [ ] T-7 Pro member clicks Join Pro: "already on Pro", no Checkout
- [ ] T-8 Upgrade Pro to Elite: prorated invoice paid, plan Elite, `plan_events` upgraded
- [ ] T-9 Upgrade with the declining card: error, still Pro, no charge
- [ ] T-10 Elite switches to Pro: `subscription_changes` pending, "Switch to Pro on <date>", Undo works
- [ ] T-11 Pro cancels with "Too expensive": banner, reason in `plan_events`, Keep my plan resumes
- [ ] T-12 Cancelled member clicks Join Pro: resume, no Checkout
- [ ] T-13 Two tabs both click Join Pro: one Checkout effect
- [ ] T-14 `/account` while signed out: sign-in panel, back to `/account` after login
- [ ] T-15 Email confirmation on a second device: Checkout opens there
- [ ] T-16 Webhook delayed over 20 s: polling message, plan appears with Refresh
- [ ] T-17 Add a fourth plan in the catalog, sync Stripe: fourth card, upgrade path, proration math
- [ ] T-18 Upgrade math shown as new month − credit = charged today
- [ ] T-19 Declined upgrade: nothing changes, invoice voided, dialog says so
- [ ] T-20 One-time item: invoice in history, `plan_events` purchased, no subscription change
- [ ] T-21 Downgrade with the webhook off: reconcile moves the member within a day, `billing_runs` logs it
- [ ] T-22 Cancelled member keeps features until period end, then `plan_events` downgrade_completed

## Next steps toward the generic VF Tech portal

1. Extract `client/src/portal/`, `supabase/functions/_shared/{catalog,plans,stripe,common}.ts` and the migration into a shared package or template repo (VF Tech's choice: npm workspace package or template). The kit already has no GG references except `config/ggTrading.ts`.
2. Write `PortalData` adapters for the CRM (contacts, plan state, invoices) and keep Supabase as one option.
3. Admin portal: edit the `plans` / `items` tables with the catalog's schema, and read `plan_events` as the change feed.
4. Module registry: `items.grants` feature flags become real access checks; `access_days` becomes expiry.
