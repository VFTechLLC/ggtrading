# How GG Trading gets published

The site has two halves, published separately.

| Half | What it is | Where it runs | How it is published |
|---|---|---|---|
| Website | Pages, pricing cards, dialogs (`client/`) | GitHub Pages, at ggtrading.io | Automatically, by the GitHub Action, on every merge to `main` |
| Backend functions | Checkout, plan changes, cancel, Stripe webhook, daily reconcile (`supabase/functions/`) | Supabase project `gbiribpgeolhwfsduluy` | By the same GitHub Action **if** the secret below is set; otherwise by hand |
| Database changes | Files in `supabase/migrations/` | Supabase | Always by hand: `npx supabase db push` |
| Stripe products and prices | From `shared/catalog.json` | Stripe | Always by hand: `node scripts/stripe-sync.mjs --key-file <key> --apply` (add `--live` for the live account) |

A change to a backend function does nothing on the live site until the functions are deployed.

## Deploying the functions by hand

From an up-to-date checkout of `main`, signed in to Supabase (`npx supabase login`):

```
git pull
npx supabase link --project-ref gbiribpgeolhwfsduluy
npx supabase functions deploy
```

## Letting GitHub deploy the functions

One secret is needed, added once by someone with access to the Supabase project.

1. In Supabase, open https://supabase.com/dashboard/account/tokens and generate a new token.
   Scope it to the GG Trading project only and give it **Edge Functions: Read and write**. Set an expiry and note
   the date. Copy the token (it starts with `sbp_`); it is shown once.
2. In GitHub, open the repository `VFTechLLC/ggtrading` → **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Name: `SUPABASE_ACCESS_TOKEN`. Secret: the token. Save.
3. To deploy straight away: **Actions** → **Build & Deploy to GitHub Pages** → **Run workflow** on `main`.
   From then on every merge to `main` deploys the functions as well as the site.

If the deploy step reports a missing permission, widen the token by the permission it names. When the token
expires, the job fails with an authorization error: generate a new one and replace the secret.

The token is never written in the repository, in a pull request or in chat. GitHub shows a secret to nobody after
it is saved.
