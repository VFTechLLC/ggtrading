-- Customer portal: plan changes (2026-12-28). Run with `npx supabase db push` or paste in the Supabase SQL editor.
-- Adds the plan-event log (the change feed a CRM will read), scheduled downgrades, and the daily reconcile job.
-- Plans are open-ended now: plan ids are validated against shared/catalog.json in the functions, not by a CHECK list,
-- so adding a plan is a catalog change plus stripe-sync, with no migration.

-- 1. Plans can be added in the catalog without a migration.
alter table public.profiles      drop constraint if exists profiles_plan_check;
alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions add column if not exists catalog_version text;

-- 2. Every plan change, by any source. Members read their own; only the functions (service role) write.
create table if not exists public.plan_events (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  subscription_id text,
  event           text not null check (event in
    ('subscribed','upgraded','downgraded','cancelled','resumed','undo_downgrade',
     'downgrade_completed','payment_failed','payment_recovered','purchased')),
  from_plan       text,
  to_plan         text,
  reason          text,                              -- cancel chip, "other:<text>", "terms:<version>", "item:<id>;grants:…"
  source          text not null default 'member' check (source in ('member','webhook','staff','reconcile')),
  amount_cents    integer,
  effective_at    timestamptz,
  catalog_version text,
  ref             text unique,                       -- Stripe object id; the same ref is written once
  created_at      timestamptz not null default now()
);
alter table public.plan_events enable row level security;
drop policy if exists "Members read their own plan events" on public.plan_events;
create policy "Members read their own plan events" on public.plan_events
  for select to authenticated using ((select auth.uid()) = user_id);
create index if not exists plan_events_user on public.plan_events (user_id, created_at desc);
create index if not exists plan_events_subscription on public.plan_events (subscription_id);

-- 3. A downgrade or step-down waiting for the renewal date (one per subscription).
create table if not exists public.subscription_changes (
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
drop policy if exists "Members read their own scheduled changes" on public.subscription_changes;
create policy "Members read their own scheduled changes" on public.subscription_changes
  for select to authenticated using ((select auth.uid()) = user_id);

-- 4. Reconciliation bookkeeping (service role only: RLS on, no policies).
create table if not exists public.billing_runs (
  id      bigint generated always as identity primary key,
  ran_at  timestamptz not null default now(),
  checked integer not null,
  changed integer not null,
  errors  jsonb
);
alter table public.billing_runs enable row level security;

-- 5. Daily check at 09:00 UTC through pg_cron + pg_net (Supabase → Database → Extensions: enable both).
--    Set the secret first: select vault.create_secret('<random string>', 'RECONCILE_TOKEN');
--    then: supabase secrets set RECONCILE_TOKEN=<the same string>
--    Skipped silently when the extensions or the secret aren't there yet, so the migration always applies.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net')
     and to_regclass('vault.decrypted_secrets') is not null
     and exists (select 1 from vault.decrypted_secrets where name = 'RECONCILE_TOKEN') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'billing-reconcile-daily';
    perform cron.schedule('billing-reconcile-daily', '0 9 * * *', $job$
      select net.http_post(
        url     := 'https://gbiribpgeolhwfsduluy.supabase.co/functions/v1/billing-reconcile',
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'RECONCILE_TOKEN'),
          'Content-Type',  'application/json'),
        body    := '{}'::jsonb
      );
    $job$);
    raise notice 'billing-reconcile scheduled daily at 09:00 UTC';
  else
    raise notice 'billing-reconcile not scheduled: enable pg_cron and pg_net and create the RECONCILE_TOKEN vault secret, then run supabase/scripts/schedule-reconcile.sql';
  end if;
end $$;
