# GG Trading: sign-in, sign-up and plan flows (build spec)

28 Dec 2026 · for `VFTechLLC/ggtrading` · Kevin has this file; Claude builds the website side, the portal build covers the account side and the Edge Functions.

This spec answers one question for every click on the site: what happens next, and where the person ends up. Design polish is out of scope. Every element needed to make the flows work is listed, with IDs (F-, B-, T-) so a PR or a test can cite them.

## 0. How to use this

| Part | File | Owner | Branch |
|---|---|---|---|
| Website entry flows (§12.1 to §12.3) | `client/src/components/AuthDialog.tsx`, `Navbar.tsx`, `PricingSection.tsx`, `contexts/AuthContext.tsx`, new `lib/planState.ts`, new `components/plan/*` | Claude | `feature/auth-entry-flows` |
| Account page and portal | `client/src/pages/Account.tsx`, new `client/src/pages/account/*` | Portal build | `feature/customer-portal` |
| Edge Functions, migration, webhook | `supabase/functions/**`, `supabase/migrations/**`, `supabase/config.toml` | Portal build | `feature/customer-portal` |
| **Plan catalog (shared contract)** | `shared/catalog.json` (canonical), `shared/catalog.ts`, `scripts/sync-catalog.mjs`, `scripts/stripe-sync.mjs`, generated `supabase/functions/_shared/catalog.json` | Portal build; everyone reads it, only it is edited | `feature/customer-portal` |
| Deploy (migrations, functions) | Supabase project GG Trading | Kevin, or portal build with a Supabase token | n/a |

Both branches change nothing in each other's files. They meet at the contracts in §14: function names, request and response bodies, and tables. Build against the contracts; if a contract changes, it changes in this file first.

The current repo already has: Supabase Auth (Google, email and password, Turnstile), a `profiles` table with `plan` and Terms columns, `billing_customers`, `subscriptions`, `invoices` and `stripe_events`, the `billing-checkout`, `billing-portal`, `billing-cancel` and `stripe-webhook` functions, and an `/account` page with plan, cancel and billing history. The new work is the routing rules, plan changes in the portal, and the missing states.

## 1. The rules

- **F-1 Account before money.** A person always has an account before Stripe Checkout opens (K-5). Checkout is only called by a signed-in session.
- **F-2 Keep the intent.** The plan a signed-out visitor picked survives every step: sign-up, email confirmation, Google's redirect, closing the tab, or confirming on another phone. It is stored twice (localStorage and `pending_plan` in the auth user's metadata) and cleared once used.
- **F-3 Resume, don't repeat.** When someone comes back signed in with an intent, the site finishes that purchase automatically: Free saves the plan, Pro and Elite open Checkout. If they already pay for a plan, the intent is dropped, because nobody gets charged twice.
- **F-4 Come back where you were.** Every auth and payment step carries a `next` / `returnTo` path and returns there. The default is `/account`.
- **F-5 One source of truth for buttons.** Every button that shows a plan or acts on one reads `planState()` (§2). No component reads `profiles.plan` directly.
- **F-6 Stripe is the money truth.** The site shows plan and status from the `subscriptions` and `invoices` tables, which only the webhook writes. A page never trusts a Checkout redirect alone.
- **F-7 Terms are for creating an account, not for logging in.** The checkbox shows only in the Create account mode, and is required for Google there too.
- **F-8 Downgrades never charge and never refund.** They take effect at the period end. Upgrades take effect at once, prorated, after a confirm step that shows the amount.
- **F-9 No account enumeration.** Messages for "email exists" or "reset sent" never confirm whether an account exists beyond what Supabase already does. The existing "this email already has an account, log in instead" message is kept, because Supabase already reveals it.
- **F-10 One catalog.** Plan names, prices, features, taglines, badges and buttons all come from `shared/catalog.json` (§2A). No component, email or function types a plan name or price. Colours stay in the skin.

## 2. Plan state

Every screen asks one function for the state. The resolver reads `profiles.plan`, the member's live rows in `subscriptions` (statuses `active`, `trialing`, `past_due`, `unpaid`), the `subscription_changes` table (§15.2) and the catalog (§2A). **Nothing is limited to four plans.** A plan is any entry in the catalog. A plan is "paid" when its `amount > 0`. A zero-price plan (Basic, today) is a plan like any other.

```ts
// client/src/portal/core/planState.ts
import { plan, type Plan } from "@shared/catalog";   // plan ids come from the catalog, not a union type
export type PlanId = string;
export type PlanState =
  | { kind: "anon" }                                                        // signed out
  | { kind: "none" }                                                        // signed in, no plan ever picked
  | { kind: "on_plan"; plan: PlanId }                                       // zero-price plan saved (Free today)
  | { kind: "pending"; plan: PlanId }                                       // account made, payment for a paid plan not finished
  | { kind: "active"; plan: PlanId; subscription: Subscription;
      renewsAt: string; cancelAtPeriodEnd: boolean;
      change?: { to: PlanId; at: string } }                                 // live paid plan
  | { kind: "past_due"; plan: PlanId; subscription: Subscription }
  | { kind: "loading" };

// helpers used by every button
export const isPaid = (id: PlanId) => plan(id).amount > 0;
export const rank  = (id: PlanId) => plan(id).amount;          // "higher" = larger amount
export const stepDownFrom = (id: PlanId) =>
  PLANS.filter((p) => p.amount < plan(id).amount && p.amount > 0)
       .sort((a, b) => b.amount - a.amount)[0]?.id ?? null;    // next lower paid plan, else null
```

How the rows map to a state:

| Rows found | State |
|---|---|
| No session | `anon` |
| No live subscription, `profiles.plan` is null | `none` |
| No live subscription, `profiles.plan` is a zero-price plan | `on_plan` |
| No live subscription, `profiles.plan` is a paid plan, account younger than 7 days, or an intent is still held | `pending` (payment was never finished) |
| Live subscription, status `active` or `trialing` | `active` |
| Live subscription, status `past_due` or `unpaid` | `past_due` |
| `subscription_changes` row with status `pending` | `active` with `change = { to, at }` |
| `active` with `cancel_at_period_end = true` | `active` with `cancelAtPeriodEnd = true` |
| `profiles.plan` not in the catalog (plan removed) | treat as `none`, with "Your old plan is no longer offered. Choose a new one." |

A `pending` state older than 7 days with no intent falls back to the member's zero-price plan (or `none`), and `profiles.plan` is corrected through `billing-reconcile` or the `membership` function.

### 2.1 What each plan card button does (rules, not a plan list)

The pricing grid renders one card per catalog plan with `visible: true`, in `order`. With two plans it shows two, with five it shows five; the grid uses `grid-cols-1 sm:grid-cols-{min(count, 4)}` and wraps beyond four. Every card follows these rules; `P` is the card's plan, `S` the member's live plan.

| Situation | Button label | Action |
|---|---|---|
| anon | `P.cta` (from catalog) | Sign-up dialog with intent `P` (zero-price plan → `membership` after sign-up; paid → Checkout) |
| none, or on a zero-price plan | `amount(P) > 0` ? "Upgrade to {P.name}" : "Choose {P.name}" | Paid → Checkout; zero-price → `membership` |
| pending for `P` | "Finish your {P.name} sign-up" | Checkout |
| active, `P` = `S` | "Current plan", disabled | — |
| active, `amount(P) > amount(S)` | "Upgrade to {P.name}" | Upgrade dialog (§8), prorated |
| active, `0 < amount(P) < amount(S)` | "Switch to {P.name} on {renewsAt:MMM d}" | Downgrade dialog, effective at period end |
| active, `amount(P) = 0` | "Step down to {P.name}" | Cancel dialog with `stepDownTo = P` |
| cancel scheduled, `P` = `S` | "Keep {S.name}" | `billing-resume` |
| change scheduled to `X`, `P` = `X` | "Changing to {X.name} on {date}" + "Undo" | `billing-resume` (undo) |
| past_due, any paid `P` | "Update payment method" | Stripe portal (no changes until the payment is fixed) |

Example with today's catalog (Basic, Pro $79, Elite $149, Elite Plus $399): on Pro, the Basic card reads "Step down to Basic", Pro reads "Your plan", Elite reads "Upgrade to Elite" and Elite Plus reads "Upgrade to Elite Plus". On Elite, Pro reads "Switch to Pro on Jan 28, 2027". Signed out, the buttons read the catalog's `cta` ("Get Started", "Go Pro", "Join Elite", "Unlock Elite Plus"). Adding a fifth plan, "VIP $299", adds one card with the skin's default look, and Elite then reads "Upgrade to VIP" while VIP on Elite reads "Switch to VIP on …", with no code change.

## 2A. One catalog for plans, prices and copy

The pricing cards, the auth dialog, the plan dialogs, the account page, the welcome emails and the Stripe sync all read one file: `shared/catalog.json`. Edit it in one PR; everything else follows. This replaces `shared/prices.json`, the hard-coded `plans` array that `PricingSection.tsx` had, and the plan lists in `lib/supabase.ts` (`PLAN_NAMES`, `isPlan`) and the Edge Functions. The copy shown here is the four-tier pricing from the site (Basic, Pro $79, Elite $149, Elite Plus $399). The schema is the shape the admin portal will edit later, first as a JSON file and then as rows, without changing any screen.

```json
{
  "version": "2026-12-28.2",
  "currency": "usd",
  "plans": [
    {
      "id": "free",
      "name": "Basic",
      "tagline": "Free access to start",
      "amount": 0,
      "interval": "month",
      "lookup_key": null,
      "tax_code": null,
      "visible": true,
      "order": 1,
      "badge": null,
      "highlight": false,
      "cta": "Get Started",
      "features": [
        "Access to Free Resources",
        "Market Insights (Delayed)",
        "Basic Community Access",
        "Limited Tools"
      ]
    },
    {
      "id": "pro",
      "name": "Pro",
      "tagline": "Real-time data and tools",
      "amount": 7900,
      "interval": "month",
      "lookup_key": "gg_pro_monthly",
      "tax_code": "txcd_10000000",
      "visible": true,
      "order": 2,
      "badge": null,
      "highlight": false,
      "cta": "Go Pro",
      "features": [
        "All Basic Features",
        "Real-Time Market Data",
        "Advanced Charting Tools",
        "Pro Watchlists & Alerts",
        "Priority Community Access"
      ]
    },
    {
      "id": "elite",
      "name": "Elite",
      "tagline": "Monthly 1-on-1 with Brandon",
      "amount": 14900,
      "interval": "month",
      "lookup_key": "gg_elite_monthly",
      "tax_code": "txcd_10000000",
      "visible": true,
      "order": 3,
      "badge": null,
      "highlight": false,
      "cta": "Join Elite",
      "spotlight": true,
      "features": [
        "Monthly 1-on-1 with Brandon",
        "All Pro Features",
        "Elite Market Analysis",
        "Advanced Risk Tools",
        "Private Discord Community"
      ]
    },
    {
      "id": "eliteplus",
      "name": "Elite Plus",
      "tagline": "Weekly 1-on-1 with Brandon",
      "amount": 39900,
      "interval": "month",
      "lookup_key": "gg_eliteplus_monthly",
      "tax_code": "txcd_10000000",
      "visible": true,
      "order": 4,
      "badge": null,
      "highlight": true,
      "cta": "Unlock Elite Plus",
      "spotlight": true,
      "features": [
        "Weekly 1-on-1 with Brandon (4x/mo)",
        "All Elite Features",
        "Institutional Grade Analytics",
        "Custom Strategy Builder",
        "VIP Discord Community"
      ]
    }
  ],
  "items": []
}
```

| Field | Meaning | Who uses it |
|---|---|---|
| `version` | Bump on every change. Recorded in Stripe subscription metadata at Checkout and in `plan_events`, so each subscription says which catalog it was bought from | stripe-sync, billing-checkout, webhook |
| `id` | Stable plan id (`free` is Basic, `pro`, `elite`, `eliteplus` today). Never renamed. The functions validate ids against this file; no database CHECK list (see §15.2) | everywhere |
| `name`, `tagline`, `features`, `cta` | Plan copy | Pricing cards, dialogs, account page, emails |
| `amount`, `currency`, `interval` | Price in cents | stripe-sync, Checkout (through the Stripe price, never typed) |
| `lookup_key`, `tax_code` | The Stripe price the plan charges through | stripe-sync, functions |
| `badge`, `highlight` | Optional ribbon text and the featured (primary-button, glow) plan | Pricing cards |
| `spotlight` | The headline perk of a plan. It is `features[0]`; the skin may draw it with a coin instead of a check | Pricing cards |
| `visible`, `order` | Show or hide a plan and set its position. A hidden plan still renders wherever a member is on it | Pricing cards; portal plan lists |
| `items` | One-time products (§2B), same idea as plans | Shop, checkout, payment history |

### Hidden plans and extra agreements (added 2026-12-29)

A plan with `"visible": false` is hidden. It stays in the catalog and syncs to Stripe like any plan, but it is on no pricing card and in no upgrade, switch or step-down list (`visiblePlans()` and `stepDownFrom()` leave it out, and `billing-cancel` refuses it as a step-down target). It is bought from its private link, `/join/<plan id>` (`client/src/portal/pages/JoinPlanPage.tsx`), which is sent to the customer. The page asks search engines not to list it. Hidden means unlisted, not secret: the plan is in the site's script and anyone holding the link can buy it. A member on a hidden plan sees it on their account page like any other plan.

A plan can need agreements on top of the Terms of Service (a waiver): it lists their ids under `"agreements"`, and each is set once in the catalog's top-level `"agreements"` list as `{ id, title, version }`. The text is site content in `client/src/lib/agreements.ts`, shown at `/agreements/<id>`. The private page and the upgrade and switch dialogs show one tick box per agreement; `billing-checkout` and `billing-change-plan` refuse the purchase unless every agreement arrives at its current version, write one row per acceptance to `agreement_acceptances` (migration `20261229120000`), and put `agreements: "<id>@<version>"` in the Stripe subscription metadata. When the text changes, bump the version.

Today's one hidden plan: **Custom Training with Brandon**, $250/month, id `custom-training`, link `/join/custom-training`, with the `custom-training-waiver` agreement.

**Typed-name signatures (added 2026-12-29).** An agreement with `"signature": "typed-name"` in the catalog is signed, not just ticked. Its row on the private page and in the upgrade and switch dialogs is a "Read and sign" button that opens the whole text in its own dialog (`SignAgreementDialog`). The member ticks a box under each section that has an `ack` line in `client/src/lib/agreements.ts`, types their full legal name under the capitalised signature statement, ticks the final box and selects Sign. The client sends `agreementSignatures: { <id>: <name> }` next to `agreements`; `requireAgreements` refuses the purchase without a usable name, and `recordAgreements` saves it in `agreement_acceptances.signed_name` (migration `20261229130000`) with the version and time. Sections marked `emphasis` render bold: release wording must be conspicuous (own screen, clear heading, capitals or bold, signature directly below) to be enforceable in Washington, so keep that styling and keep the waiver out of the Terms of Service.

The Custom Training Waiver text (version `2026-12-29`) is a strength training, bodybuilding and nutrition coaching release between the member and Brandon Iwata and GGTrading LLC, written for Washington law with King County venue, remote coaching only. It is a starting draft and **has not been reviewed by a lawyer**; have a Washington attorney review it before the plan's link goes to customers, and bump the agreement's `version` with every change to the text.

Any number of plans and items can be added. These four are just today's entries. Two rules keep the code honest: nothing in the client or functions names a plan id except tests and the catalog, and a plan is treated as paid or free by its `amount`, never by its id.

## 2B. One-time products

Ad hoc purchases (a workshop, a recording pack, a one-off session) live in the same catalog under `items`:

```json
"items": [
  {
    "id": "orb-workshop",
    "name": "ORB Workshop Recording",
    "description": "90-minute session with Brandon on the 6:30 ORB setup",
    "amount": 1900,
    "currency": "usd",
    "lookup_key": "gg_item_orb_workshop",
    "tax_code": "txcd_10000000",
    "visible": true,
    "order": 1,
    "grants": ["library:orb-workshop"],
    "access_days": null
  }
]
```

- `billing-checkout { kind: "item", id }` opens Checkout in `mode: "payment"` (no subscription). The `stripe-webhook` saves the invoice through the existing `saveInvoice`, which already accepts invoices without a subscription (`subscription_id` is nullable).
- `grants` names feature flags the purchase unlocks. Today the flag is only recorded on the invoice metadata and in `plan_events` (`event = 'purchased'`). When the module registry lands, access is checked by feature, so a one-time purchase and a plan grant the same way (spec CC-51).
- `access_days` sets an expiry later; `null` means "for as long as the account exists".
- Items never affect plan state, the plan cards or downgrade rules. They show in the payment history as today, and later on a "Purchases" section of `/account`.


**How the one file reaches every layer**

- `shared/catalog.ts`: typed loader (validated by `shared/catalog.test.ts`) with `PLANS` (sorted by `order`), `visiblePlans()`, `plan(id)`, `formatAmount(cents)` and a test that every id has a unique lookup key and a price of 0 exactly when it has no lookup key. Every client component imports from here, never from the JSON directly. `PLAN_NAMES` in `lib/supabase.ts` is deleted; names come from `plan(id).name`.
- Edge Functions are deployed from `supabase/functions/` only, so they cannot import `shared/`. `scripts/sync-catalog.mjs` copies `shared/catalog.json` to `supabase/functions/_shared/catalog.json`; a vitest test (in `shared/catalog.test.ts`) fails when the copy differs. `pnpm sync:catalog` runs the copy; `--check` only compares. The copy is never edited by hand.
- `scripts/stripe-sync.mjs` reads `shared/catalog.json`: one product per paid plan, one active price per lookup key, a changed amount gets a new price that takes over the lookup key, and existing subscribers keep theirs (already built, now pointed at the new file).
- Stripe Customer Portal: card updates, invoices and cancel. Switching plans stays off (§16).
- Later, the admin portal edits this same schema (a `plans` table with the same fields). The loader is the only thing that changes.

**The rule for the two branches:** neither branch types a plan name, price or feature. If a screen needs a new plan-related string, it goes in the catalog (`cta`, `badge`) or is a template in `planState.ts` ("Upgrade to {name}", "Your plan") filled from the catalog. Colour per tier is skin: a `tierAccent` map in the theme keyed by plan id (`primary` for Pro, `info` for Elite), not a field in the catalog.

**Changing a price, step by step:** edit `amount` and bump `version` in one PR; merge; run `node scripts/stripe-sync.mjs --key-file <key> --apply`; the pricing cards, portal and emails show the new price at once, and existing members stay on the price they paid for.

## 3. Entry points

| Where | Signed out | Signed in |
|---|---|---|
| Header "Log in" | Dialog, Sign in mode, `next = /account` (or the current page if it is `/account`) | Hidden |
| Header "Join Now" | Scrolls to `#pricing` (or goes to `/#pricing`) | Replaced by the account menu (§11.2) |
| Pricing card button | Dialog, Create account mode, `intent = plan`, `next = /#pricing` | §2.1 |
| `/account` while signed out | Page shows a sign-in panel; its button opens Sign in mode with `next = /account` | Normal account page |
| Email confirmation link | n/a | Lands on `/account?welcome=1`; F-3 resumes |
| Password reset link | ResetPasswordDialog (exists), then `next` | Same |
| Welcome or receipt email link | Sign in with `next = /account` | `/account` |

![Entry routes: every click and where it goes](diagrams/1-entry-routes.png)

## 4. Flow A: new visitor buys a paid plan, email sign-up

![Flow A sequence: new paid member by email](diagrams/2-paid-signup-sequence.png)

1. Visitor clicks "Join Pro" on the pricing card. `openAuth({ mode: "signup", plan: "pro", next: "/#pricing" })` writes `gg-pending-plan = pro` and `gg-auth = {plan, next}` to localStorage.
2. The dialog opens in Create account mode: title "Join GG Trading Pro", Google button, email, password, Terms box, Turnstile, "Create account".
3. `signUp` runs with `data: { terms_version, pending_plan: "pro" }` and `emailRedirectTo = origin + "/account?welcome=1&next=/#pricing"`.
4. Supabase returns no session (confirmation on), so the dialog switches to the "Check your email" state.
5. The visitor clicks the link in the email. Supabase signs them in and returns them to `/account?welcome=1`.
6. `AuthContext` runs the resume (§7): it saves the Terms acceptance to the profile, reads the intent, clears it, and calls `billing-checkout {plan: "pro", returnTo: "/#pricing"}`.
7. Stripe Checkout opens. Paying returns them to `/#pricing?billing=success`. The billing return handler polls for the subscription (§8), then sends them to `/account` with the welcome state.
8. Back in the site header, the Log in and Join Now buttons have become the avatar with the PRO chip.

## 5. Flow B: new visitor buys a paid plan, Google

1. Steps 1 to 2 as in Flow A. If the Terms box isn't ticked, Google is blocked with "Please agree to the Terms of Service first."
2. Google sign-in uses `redirectTo = origin + "/account?welcome=1&next=/#pricing"` when an intent is present, otherwise the current page.
3. Supabase returns the visitor signed in. Step 6 of Flow A runs unchanged.
4. Edge case: if the Google account already has a paid plan, the intent is dropped with the message "You're already on Pro. We didn't charge you again." and the visitor lands on `/account`.

## 6. Flow C: new visitor joins Free

1. "Get Started Free" opens Create account mode with intent `free`. Or the visitor signs up with no intent, then clicks Free later.
2. On first signed-in load with intent `free`, the resume calls `membership {plan: "free"}`, which saves `profiles.plan = free`, sends the welcome email and shows "You're on Free. Upgrade any time."
3. They land on `/account`, which shows the Free card and the upgrade options.

## 7. Flow D: existing member signs in

1. "Log in" opens Sign in mode (no Terms box). Google or email plus password, with "Forgot password?".
2. With no intent: after `SIGNED_IN`, go to `next`, default `/account`.
3. With an intent (they had clicked a plan first): the resume (§7 below) runs.
4. Wrong password: "Email or password is wrong." Unconfirmed email: "Confirm your email first." plus a "Resend email" button (`supabase.auth.resend({ type: "signup", email })`). Rate limited: "Too many attempts. Try again in a few minutes."
5. If they were signed in and clicked a plan: no dialog, §2.1 applies.

### The resume function (runs once per `SIGNED_IN` with an intent)

```
intent = localStorage gg-auth.plan ?? user.user_metadata.pending_plan
if (!intent) -> go to next; done
clear intent (localStorage + updateUser({ data: { pending_plan: null } }))
if (live paid subscription exists) -> toast "already on X, not charged again"; go to /account
if (intent == free) -> membership {plan: free}; go to next
else -> billing-checkout {plan: intent, returnTo: next}
       -> enabled: false (test gate) -> membership fallback, as today
       -> error -> toast, go to /account (account exists; intent kept so they can retry)
```

The resume must run once per sign-in, not once per render. Use the existing `joining` ref pattern.

## 8. Flow E: member changes plan

The rules depend on price, not on which plans exist. "Higher" means a larger `amount` in the catalog; ties are not allowed by the catalog test.

| Move | UI | Function | Stripe call | Effective |
|---|---|---|---|---|
| zero-price / none → paid | Checkout | `billing-checkout {kind:"plan", id}` | Checkout session | After payment |
| → higher plan (upgrade) | Upgrade dialog | `billing-change-plan` `preview`, then `confirm` | `subscriptions.update`: item price = target, `proration_behavior: "always_invoice"`, `billing_cycle_anchor: "now"`, `payment_behavior: "error_if_incomplete"` | Today; new month starts today |
| → lower paid plan (downgrade) | Downgrade dialog | `billing-change-plan` `schedule` | Subscription schedule: current price to period end, target price after | Period end |
| → zero-price plan, or cancel | Cancel dialog | `billing-cancel` `reason`, optional `stepDownTo` | `cancel_at_period_end` (or schedule to the zero-price plan) | Period end, no refund |
| cancel scheduled → keep | "Keep {plan}" | `billing-resume` | `cancel_at_period_end: false` | Plan continues |
| change scheduled → undo | "Undo" | `billing-resume` | `subscription_schedules.release` | Plan continues at the current price |
| any paid → any, while past due | Blocked | — | — | "Update your payment method first." |

### Prorated upgrades

An upgrade resets the billing cycle. Stripe credits the unused part of the current plan and charges a full month of the new plan, so the first charge is the difference for a full month (the owner's example: $100.00 − $49.50 = $50.50), or less if the upgrade happens mid-month.

The dialog shows the calculation, never just a total:

```
Upgrade to Elite
Effective today, Jan 3, 2027
  Elite, one month from today            $100.00
  Credit for unused Pro (Jan 3–28)      −$41.25
  ------------------------------------------------
  Charged today                           $58.75
  Sales tax: calculated by Stripe at payment
Next charge: $100.00 on Feb 3, 2027, then $100.00 each month.
```

- `preview` returns `{ from_plan, to_plan, new_month_cents, credit_cents, charge_today_cents, tax_cents, next_charge_at }`. `credit_cents` comes from the preview's negative proration line; `tax_cents` from the preview's total tax, labelled "estimated".
- `confirm` repeats the calculation on the server; if `charge_today_cents` differs by more than 1 cent from the `preview` the member saw (for example, midnight passed), it returns 409 `{ error: "The amount changed. Please review again.", preview }` and the dialog refreshes.
- A Terms box for the new plan is required (F-7 pattern); the version is stored in `plan_events.reason` as `terms:<version>`.
- Declined card: `payment_behavior: "error_if_incomplete"` means nothing changes and the invoice is voided. The dialog shows "Your card was declined. Nothing changed. Try another card under Update payment method."

### Downgrades and cancellation keep the plan until the paid month ends

Already covered above and in the webhook: the member keeps every feature until `current_period_end`, sees "Your Elite plan changes to Pro on Jan 28, 2027" (or "ends on"), can undo, and the switch happens on Stripe's side at the period end. The webhook's `customer.subscription.updated` at that moment moves `subscriptions.plan` and `profiles.plan`, and writes `plan_events` `downgrade_completed`. `billing-reconcile` (§15.3) catches the day if the event is missed.

## 9. Checkout return handling

A `BillingReturn` handler runs in `AuthContext` on every page:

- `?billing=success`: toast "Payment received. Setting up your plan…"; poll `subscriptions` every 2 s, up to 10 tries (exists in `Account.tsx`, move it here); then refresh plan state. If the path isn't `/account`, go to `/account?welcome=1`. Remove the query with `history.replaceState`.
- `?billing=cancelled`: toast "No charge. Your account is ready. Finish your Pro sign-up any time from Pricing or your account page." Remove the query. Stay where they are.
- `?welcome=1` on `/account`: the welcome state (§10).

## 10. Where they land: `/account` states

| State | What the page shows |
|---|---|
| anon | "Log in to see your plan, cancel and see your billing history." One "Log in" button (Sign in mode, `next = /account`). |
| none | "You don't have a plan yet." + "See plans" (`/#pricing`). Free card shown. |
| pending | "Finish your Pro sign-up": plan, price, "Continue to payment" (`billing-checkout`), "Choose a different plan", "I'll decide later" (sets Free via `membership`). |
| free | Free card, "Upgrade" buttons for Pro and Elite. |
| active, `welcome=1` | Green welcome panel "You're on Pro. Here's what you can do next." with the first steps: connect Discord, open the library (links can be placeholders until modules land), Manage billing. Plan card below. |
| active | Plan card: plan, price, renews date, card on file. Buttons: Upgrade, Switch (if Elite), Update payment method, Cancel. Billing history table (exists). |
| active, cancel scheduled | Banner "Your Pro plan ends on Jan 28, 2027." + "Keep my plan" (`billing-resume`). |
| active, change scheduled | Banner "Changes to Pro on Jan 28, 2027." + "Undo" (`billing-resume`). |
| past_due | Red banner on every page: "Your last payment didn't go through. Update your card to keep Pro." + button to the Stripe portal. Plan card shows the state. |
| Stripe unreachable | Plan and status still show, from the tables, with "Billing details are unavailable right now." |

## 11. Data written at each step (the schema)

Nothing new is needed for the entry flows except the two tables in §15.2. This table is what gets written, by whom, in order.

| Step | Trigger | Written by | Row |
|---|---|---|---|
| 1 | Sign-up (email or Google) | Supabase trigger `handle_new_user` | `profiles` (id, email, full_name) |
| 2 | First signed-in load with a ticked Terms box | Client, RLS-restricted update | `profiles.terms_version`, `terms_accepted_at` |
| 3 | Visitor picks a plan while signed out | Client | localStorage `gg-auth`, auth metadata `pending_plan` (survives email confirmation) |
| 4 | Checkout opened | `billing-checkout` → `stripeCustomerFor` | `billing_customers` (user_id ↔ stripe_customer_id), idempotent |
| 5 | Payment succeeds | Webhook `checkout.session.completed` | `subscriptions` (Stripe id, plan, status, period end), `profiles.plan` = paid plan; welcome emails |
| 6 | Any invoice | Webhook `invoice.*` | `invoices` (amounts, payment method, receipt URLs) |
| 7 | Free chosen | `membership` | `profiles.plan = free`, `plan_selected_at` |
| 8 | Upgrade | `billing-change-plan` | `plan_events` (upgraded, from, to, amount); Stripe sub updated → webhook saves `subscriptions` |
| 9 | Downgrade | `billing-change-plan` | `subscription_changes` (pending, to_plan, effective_at, schedule id), `plan_events` (downgraded) |
| 10 | Cancel | `billing-cancel` | `plan_events` (cancelled, reason); webhook saves `cancel_at_period_end` |
| 11 | Resume or undo | `billing-resume` | `subscription_changes.status = released`; `plan_events` (resumed / undo_downgrade) |
| 12 | Period ends | Webhook `customer.subscription.updated/deleted`, `subscription_schedule.released` | `subscriptions` updated or dropped, `profiles.plan` follows, `plan_events` (downgrade_completed) |

Later, when a CRM is connected, step 1 gets a sibling row `crm_contacts (user_id ↔ crm_contact_id)` written through the data adapter. Nothing on this page changes.

## 12. Screen elements (function-level checklist)

### 12.1 Auth dialog (`AuthDialog.tsx`)

Props: `open`, `onOpenChange`, `options: { mode: "signin" | "signup"; plan?: PlanId; next?: string }`.

| Element | signin | signup |
|---|---|---|
| Title | "Welcome back" | "Create your account" or `Join GG Trading ${PLAN}` |
| Subtitle | "Log in to your GG Trading account." | "Free account. You can pick a plan now or later." or `Sign up to continue with ${PLAN} — ${price}/month.` |
| Terms box | No | Yes, required; link opens `/terms` in a new tab; copy: "I agree to the Terms of Service, including that all sales are final. Needed to create an account." |
| Google button | "Continue with Google" | "Continue with Google" (Terms first) |
| Email, password | Yes, `autocomplete` current-password | Yes, new-password, min 8 |
| "Forgot password?" | Yes | No |
| Submit | "Log in" | "Create account" |
| Switch link | "New here? Create an account" (keeps plan and next) | "Already have an account? Log in" (keeps plan and next) |
| Turnstile | Yes | Yes |
| checkEmail state | n/a | "Check your inbox at <email> and click the link to confirm." + "We'll finish your Pro sign-up when you're back." (when a plan is held) + "Resend email" + "Use a different email" |
| Email exists at sign-up | — | Switch to signin mode, keep the plan, toast "This email already has an account. Log in instead." |
| Test mode banner | "Test mode: no payment is taken." when `billing-checkout` answers `enabled: false` | Same |

Closing the dialog keeps the intent. Opening Log in again later continues it.

### 12.2 Header (`Navbar.tsx`)

| State | Desktop right side |
|---|---|
| anon | "Log in" (ghost) · "Join Now" (primary, scrolls to pricing) |
| free / none | Avatar initials · dropdown: "My account" (/account), "Upgrade" (/#pricing), "Log out" |
| active pro / elite | Avatar initials + plan chip (PRO violet, ELITE blue) · dropdown: "My account", "Manage membership" (/account), "Log out" |
| pending | Avatar + chip "SETUP" · dropdown: "Finish sign-up" (/account) |
| past_due | Avatar + chip with a red dot · dropdown adds "Fix payment" (Stripe portal) |

Initials come from `full_name` (first letters of two words), otherwise the first letter of the email. Mobile menu shows the same items stacked.

### 12.3 Pricing cards (`PricingSection.tsx`)

Cards render from `shared/catalog.json` (§2A): name, price, tagline, features, badge, highlight, in `order` among `visible` plans. Buttons follow §2.1 exactly. The button label is the only thing that changes; card content stays. A small line under the grid: when signed in on a paid plan, "You're on Pro. Changes and cancellation are on your account page."

### 12.4 Plan dialogs (`client/src/portal/components/PlanDialogs.tsx`)

`UpgradeDialog`: from plan, to plan, effective "Today", prorated amount (from preview), new renewal date, Terms box, "Not now", "Upgrade now" (busy state). Error area for declines.

`DowngradeDialog`: from, to, effective date (`renewsAt`), "You keep Elite until <date>. You'll pay $79/month from then.", "Not now", "Switch on <date>".

`CancelDialog`: choices in order: "Keep my {plan}" (primary), "Step down to {next lower paid plan} on <date>" (secondary, when `stepDownFrom(current)` is not null), "Continue cancelling" (text link, always available; the offer never blocks it). Reason chips (optional): "Too expensive", "Not using it enough", "Missing features", "Other". Copy: "You keep Pro until <date>. Sales are final, so this month isn't refunded."

All of these call the functions in §14 and then refresh `planState`.

## 13. Messages (copy)

| Event | Message | Kind |
|---|---|---|
| Email exists at sign-up | "This email already has an account. Log in instead, or use Continue with Google if you signed up that way." | info |
| Wrong password | "Email or password is wrong." | error |
| Unconfirmed email | "Confirm your email first. We can send the link again." | error |
| Terms not ticked | "Please agree to the Terms of Service first." | error |
| Checkout cancelled | "No charge. Your account is ready. Finish your Pro sign-up any time." | info |
| Payment received | "Payment received. Setting up your plan…" | success |
| Resume found existing plan | "You're already on Pro. We didn't charge you again." | info |
| Free joined | "You're on Free. Upgrade any time." | success |
| Upgrade done | "You're on Elite." | success |
| Upgrade declined | "Your card was declined. Nothing changed. Try another card under Update payment method." | error |
| Downgrade scheduled | "Switching to Pro on Jan 28, 2027. Undo any time before then." | success |
| Cancelled | "Cancelled. You keep Pro until Jan 28, 2027." | success |
| Resumed | "Welcome back. Your Pro plan continues." | success |
| Test mode | "Test mode: no payment is taken." | banner |

## 14. Edge cases

| Case | Behaviour |
|---|---|
| Double-click "Join Pro" | Buttons disable while busy; `billing-checkout` uses an idempotency key `gg-checkout-${userId}-${plan}-${YYYYMMDDHH}` |
| Checkout opened while a live paid plan exists | `billing-checkout` answers 409 "You already have a plan." The client refreshes state and shows the plan card |
| Email confirmation arrives on another device | Works: the intent is in metadata, not only localStorage |
| Email confirmation clicked twice | Supabase ignores the second; resume runs once (`joining` ref) |
| Confirmed, then closed the tab before Checkout | Account has `pending` state; pricing shows "Finish your Pro sign-up"; `/account` shows the pending panel |
| Signed in with Google when the account was made by email | Works when Supabase "link identities with the same email" is on (setting in §15). Otherwise the member gets "log in with your email and password" |
| Upgrade while past_due | Blocked: "Update your payment method first." Button sends them to the Stripe portal |
| Cancel, then click "Join Pro" again | The card says "Keep Pro" → `billing-resume`, not Checkout |
| Downgrade scheduled, then Upgrade clicked | `billing-change-plan` releases the schedule first, then upgrades prorated |
| Free account clicks Pro | Normal Checkout; the existing Stripe customer is reused |
| Return URL tampered (`returnTo` to another domain) | The function keeps only same-origin paths (the `billing-portal` pattern); otherwise `/account` |
| Webhook late (Stripe success, no row yet) | Poll for 20 s, then show "Payment received. Your plan will appear within a minute." with a Refresh button |
| Profile read fails | Plan buttons disabled, with "Can't load your account right now." and a Retry |

## 15. Backend contracts

### 15.1 Edge Functions

All functions: `verify_jwt = false`, the signed-in user checked inside (`requestUser`), CORS as in `_shared/common.ts`, same error shape `{ error: string }`. Every plan or item id is validated against the catalog copy at `supabase/functions/_shared/catalog.json`; an unknown id is 400. No function lists plan ids.

**`billing-checkout`** (exists; change): request `{ kind: "plan" | "item", id: string, returnTo?: string }` (the old `{plan}` body is accepted while the site deploys). Plans: `mode: "subscription"` as today, metadata `{ gg_user_id, plan, terms_version, catalog_version }`. Items: `mode: "payment"`, `line_items` from the item's lookup key, metadata `{ gg_user_id, item, catalog_version }`, no `subscription_data`. `returnTo` is a same-origin path, default `/account`; `success_url` / `cancel_url` carry `billing=success` / `billing=cancelled`. Response `{ enabled: true, url }`, `{ enabled: false }` (test gate), or 409 if a live subscription already exists.

**`billing-change-plan`** (new): request `{ mode: "preview" | "confirm" | "schedule", id: string, expectedChargeCents?: number, termsVersion?: string }` (the confirm call carries the amount the member saw).

- Finds the caller's live subscription; 404 if none. Same plan: `{ ok: true, noop: true }`.
- Compares `amount` of current and target from the catalog: target higher → upgrade path, lower → schedule path, equal is a noop. Ids are never compared.
- `preview` (upgrade): `invoices.createPreview` with `subscription_items: [{ id, price: target }]`, `proration_behavior: "always_invoice"`, `subscription_billing_cycle_anchor: "now"`. Returns `{ from_plan, to_plan, new_month_cents, credit_cents, charge_today_cents, tax_cents, next_charge_at }` (cents), as shown in §8.
- `confirm` (upgrade): requires `termsVersion`; re-runs the preview, returns 409 if `charge_today_cents` moved more than 1 cent; then `subscriptions.update` with the target item, `proration_behavior: "always_invoice"`, `billing_cycle_anchor: "now"`, `payment_behavior: "error_if_incomplete"`, idempotency key `gg-up-${subId}-${targetId}`. Writes `plan_events` (upgraded, from, to, charge_today_cents). Response `{ ok: true }`.
- `schedule` (downgrade): releases any existing schedule, `subscription_schedules.create({ from_subscription })`, `update` with two phases: current item until `current_period_end`, target item after. Writes `subscription_changes` (pending) and `plan_events` (downgraded). Response `{ ok: true, effective_at }`.

**`billing-resume`** (new): request `{ subscription }`. Pending schedule → `subscription_schedules.release`, `subscription_changes.status = released`, `plan_events` undo_downgrade. Otherwise `cancel_at_period_end: false`, `plan_events` resumed. Response `{ ok: true }`.

**`billing-cancel`** (exists; change): request `{ subscription, reason?: string, stepDownTo?: string }`. Without `stepDownTo`: `cancel_at_period_end: true`. With `stepDownTo` (a lower plan from the catalog): schedule to it at period end. Writes `plan_events` (cancelled, reason, to_plan). Reason is one of the four chips or `other:<text>` (≤ 500 chars).

**`stripe-webhook`** (exists; change): keep re-reading every object from Stripe. Add `subscription_schedule.released` (mark released) and `subscription_schedule.updated` (record applied changes), and `invoice.payment_failed` (one `plan_events` payment_failed per invoice). Welcome and receipt emails take names from the catalog copy.

**`billing-reconcile`** (new, §15.3): re-reads Stripe for every live subscription and every subscription with a pending change.

**`membership`** (exists): unchanged except that it validates the plan against the catalog.

### 15.2 Migration `20261228180000_plan_changes.sql`

Plan ids are open-ended now, so the migration drops the old fixed lists and does not add new ones.

```sql
-- Plans can be added in the catalog without a migration.
alter table public.profiles      drop constraint if exists profiles_plan_check;
alter table public.subscriptions drop constraint if exists subscriptions_plan_check;

create table public.plan_events (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  subscription_id text,
  event           text not null check (event in
    ('subscribed','upgraded','downgraded','cancelled','resumed','undo_downgrade',
     'downgrade_completed','payment_failed','payment_recovered','purchased')),
  from_plan       text,
  to_plan         text,
  reason          text,
  source          text not null default 'member',   -- member | webhook | staff | reconcile
  amount_cents    integer,
  effective_at    timestamptz,
  created_at      timestamptz not null default now()
);
alter table public.plan_events enable row level security;
create policy "Members read their own plan events" on public.plan_events
  for select to authenticated using ((select auth.uid()) = user_id);
create index plan_events_user on public.plan_events (user_id, created_at desc);

create table public.subscription_changes (
  subscription_id    text primary key references public.subscriptions (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  from_plan          text not null,
  to_plan            text not null,
  stripe_schedule_id text not null,
  effective_at       timestamptz not null,
  status             text not null default 'pending' check (status in ('pending','released','applied')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
alter table public.subscription_changes enable row level security;
create policy "Members read their own scheduled changes" on public.subscription_changes
  for select to authenticated using ((select auth.uid()) = user_id);

-- Reconciliation bookkeeping.
create table public.billing_runs (
  id           bigint generated always as identity primary key,
  ran_at       timestamptz not null default now(),
  checked      integer not null,
  changed      integer not null,
  errors       jsonb
);
alter table public.billing_runs enable row level security;   -- service role only

-- Daily job: 09:00 UTC. Needs the pg_cron and pg_net extensions (Supabase → Database → Extensions).
select cron.schedule('billing-reconcile-daily', '0 9 * * *', $$
  select net.http_post(
    url     := 'https://gbiribpgeolhwfsduluy.supabase.co/functions/v1/billing-reconcile',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'RECONCILE_TOKEN')),
    body    := '{}'::jsonb
  );
$$);
```

All writes to these tables use the service role inside the functions and the webhook. Members only read.

### 15.3 Keeping subscriptions true: events plus a daily check

- **Event-driven (real time).** Stripe sends `customer.subscription.created/updated/deleted` on every upgrade, downgrade, cancellation, resume and period-end switch, and `invoice.paid/payment_failed` on every renewal. The webhook re-reads each object from Stripe before saving, so a repeated, late or out-of-order event gives the same result. This is what moves a Pro member to the lower plan at 00:00 on the renewal date and starts the new period on a successful renewal. Nothing needs to run at the end of the month for the normal case.
- **Daily check (the safety net).** `billing-reconcile` runs every day at 09:00 UTC by `pg_cron`. It lists every row in `subscriptions` with a live status and every `subscription_changes` with status `pending`, re-reads each from Stripe, saves any difference through the same `saveSubscription` the webhook uses, and writes one `billing_runs` row. For pending changes whose `effective_at` has passed, it re-reads and marks them `applied`.
- **Missed-event alert.** `billing-reconcile` emails `ALERT_EMAIL` (default `ADMIN_EMAIL`) when Stripe reports undelivered webhook events for the endpoint in the last 24 hours (`/v1/events?delivery_success=false`), and when any reconcile call fails. Same rule as the vftech.io roadmap's phase 5.
- **Manual run.** Staff can call it any time with the `RECONCILE_TOKEN` secret (`Authorization: Bearer …`). Members cannot call it.
- **The site never trusts its own timers.** A page opening on the renewal day shows whatever the tables say, and the tables are correct within seconds through the webhook, or within a day through the reconcile job.

## 16. Supabase and Stripe settings (Kevin)

- Auth → URL configuration: Site URL `https://ggtrading.io`; redirect URLs `https://ggtrading.io/account**`, `https://www.ggtrading.io/account**`, `http://localhost:3000/account**`.
- Auth → Email confirmation: on. Resend: already set up.
- Auth → "Link identities with the same email": on, so Google after email sign-up lands in one account.
- Stripe: Customer Portal → "Customers can switch plans" off, so all plan changes go through `billing-change-plan` (same rule as vftech.io).
- Stripe: prices `gg_pro_monthly` and `gg_elite_monthly` already exist (test mode). Keep `BILLING_TEST_EMAILS` until the live switch.
- Deploy: `npx supabase db push` (or the SQL editor) for the migration, then `npx supabase functions deploy` for the changed functions and `npx supabase secrets set` if anything new is needed.

## 17. Acceptance tests

Run in Stripe test mode with `BILLING_TEST_EMAILS` covering the test addresses. Card 4242 4242 4242 4242 succeeds; 4000 0000 0000 0341 declines.

| # | Given / when | Then |
|---|---|---|
| T-1 | Signed-out visitor clicks Join Pro, signs up by email, confirms | Lands on `/account?welcome=1`, then Checkout opens with Pro at $79. After paying, `/account` shows the welcome state and the header shows the PRO chip |
| T-2 | As T-1 but cancels on the Stripe page | Back at pricing with the "No charge…" message, signed in, Pro card says "Finish your Pro sign-up" |
| T-3 | Signed-out visitor clicks Join Elite, uses Google | Checkout opens for Elite with no second sign-up step |
| T-4 | Signed-out visitor clicks Get Started Free, signs up | `profiles.plan = free`, header shows Free menu, Free card says "Current plan" |
| T-5 | Existing member clicks Log in, no intent | Lands on `/account`; pricing shows current plan states |
| T-6 | Existing member signs in after clicking Elite earlier | If on Pro: upgrade dialog, no Checkout. If no plan: Checkout for Elite |
| T-7 | Member on Pro, already paying, clicks Join Pro | No Checkout, "already on Pro" message, `/account` |
| T-8 | Pro member upgrades to Elite, confirms preview | Pro-rated invoice paid today, plan is Elite, `plan_events` has upgraded |
| T-9 | Pro member upgrades with declining card 4000 0000 0000 0341 | Error shown, plan still Pro, no charge |
| T-10 | Elite member switches to Pro | `subscription_changes` pending; pricing shows "Changing to Pro on <date>"; Undo works |
| T-11 | Pro member cancels with reason "Too expensive" | Cancel scheduled, banner on `/account`, reason in `plan_events`, "Keep my plan" resumes |
| T-12 | Cancelled member clicks Join Pro | Resume, no Checkout |
| T-13 | Two tabs, both click Join Pro | One Checkout session effect (idempotency key); the second tab shows the plan state |
| T-14 | Signed-out visitor opens `/account` directly | Sign-in panel; after login, back on `/account` |
| T-15 | Email confirmation opened on a second device | Checkout opens there; the first device shows the plan once the webhook lands |
| T-16 | Webhook delayed > 20 s after payment | Polling message and Refresh button; plan appears without a reload once the row lands |

| T-17 | A fourth plan "VIP $299" is added to the catalog, synced to Stripe test | A fourth card appears; Pro member sees "Upgrade to VIP"; prorated dialog shows the math; existing members keep their prices |
| T-18 | Pro member ($49.50 catalog) upgrades to a $100 plan at the start of the month | Dialog shows $100.00 − $49.50 = $50.50 (or the real credit mid-month), charged today, next charge $100 one month later |
| T-19 | Upgrade confirmed, card declined | Nothing changes, the prorated invoice is voided, the dialog says so |
| T-20 | One-time item bought | Invoice in history, no subscription change, `plan_events` purchased, no renewal |
| T-21 | Downgrade scheduled; renewal date passes with the webhook switched off | `billing-reconcile` moves the member to the lower plan within a day and logs the change |
| T-22 | Cancelled member keeps every feature until period end | Header still shows PRO until the switch, then Free; `plan_events` downgrade_completed |

## 18. Defaults chosen (change any before build)

- The auth dialog keeps today's structure (one dialog, two modes) instead of separate `/login` and `/signup` pages.
- After email confirmation the purchase resumes automatically to Checkout, matching the dialog's "We'll finish your sign-up" promise. No extra confirm screen for new purchases; Stripe Checkout is the confirm screen.
- `next` defaults to `/account`.
- Downgrades use a Stripe subscription schedule; undoing one releases the schedule.
- The catalog lives in `shared/catalog.json` now and moves to the admin portal later, same schema. Plans and items are open-ended: add an entry and sync Stripe, no code change.
- Upgrades reset the billing cycle (credit for unused time, a full month of the new plan), so the first charge equals the price difference for a full month. Stripe's alternative (keep the renewal date) can be switched by dropping `billing_cycle_anchor: "now"`.
- Reconciliation runs daily at 09:00 UTC; webhooks handle the real-time case.
- Emailed-code sign-in (spec CC-1 default) is not in this milestone. Passwords plus Google stay, and the dialog's mode split makes adding codes later a third mode.

## 19. Terms of Service

The prototype Terms are in `GG-Trading-Terms-of-Service-PROTOTYPE.md` (same package). The flow already does what California's auto-renewal law expects: clear price and renewal terms before Checkout, a confirmation email at subscribe and at cancel, and online cancellation in one dialog where the "keep me" offer never blocks "Continue cancelling". When Kevin approves the Terms, `TERMS_VERSION` changes, `Terms.tsx` is replaced, and every new sign-up and upgrade records the version.


*Built 2026-12-28 on branch `feature/customer-portal`. Status and the file map are in `EXECUTION.md`.*
