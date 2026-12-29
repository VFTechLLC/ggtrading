# Stripe key for GG Trading

`STRIPE_SECRET_KEY` (a Supabase Edge Function secret, never in the repo) can be a full secret key (`sk_live_…`) or a
restricted key (`rk_live_…`). The code treats both the same. A restricted key needs these permissions, taken from every
Stripe call in `supabase/functions/` and `scripts/stripe-sync.mjs`:

| Permission | Access | Used for |
|---|---|---|
| Products | Write | `stripe-sync`: one product per paid plan |
| Prices | Write | `stripe-sync`: the monthly price with the plan's lookup key |
| Checkout Sessions | Write | `billing-checkout`: subscribe and one-time items |
| Subscriptions | Write | plan changes, cancel, resume, reconcile |
| Subscription Schedules | Write | downgrades at the end of the period |
| Customer Portal (configurations, sessions) | Write | `stripe-sync` sets it up; `billing-portal` opens it |
| Invoices | Write | the upgrade price preview (`invoices/create_preview`) |
| Webhook Endpoints | Write | creating the live webhook once |
| Account | Read | log line in `stripe-sync` (optional) |
| Customers | Read | linking members to Stripe customers |
| Events | Read | `billing-reconcile` |
| Payment Methods | Read | showing the card on the account page |

Products, Prices, Customer Portal configuration and Webhook Endpoints writes are only needed for setup and for catalog
changes; they can be switched off between `stripe-sync` runs.
