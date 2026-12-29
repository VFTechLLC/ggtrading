-- Extra agreements (2026-12-29). Run with `npx supabase db push` or paste in the Supabase SQL editor.
-- Some plans need an agreement on top of the Terms of Service: Custom Training with Brandon needs a waiver.
-- The plan lists it in shared/catalog.json ("agreements"); the member ticks it before paying or switching, and
-- billing-checkout / billing-change-plan write one row here per acceptance. Those functions refuse to sell the plan
-- when this write fails, so run this before sending anyone the plan's private link.
-- No plan row is needed anywhere: plans come from the catalog.

create table if not exists public.agreement_acceptances (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  agreement_id text not null,                        -- catalog agreement id, e.g. 'custom-training-waiver'
  version      text not null,                        -- the catalog version of the text the member saw
  plan         text,                                 -- the plan it was accepted for
  source       text not null default 'checkout' check (source in ('checkout','change-plan','staff')),
  accepted_at  timestamptz not null default now()
);
alter table public.agreement_acceptances enable row level security;
drop policy if exists "Members read their own agreement acceptances" on public.agreement_acceptances;
create policy "Members read their own agreement acceptances" on public.agreement_acceptances
  for select to authenticated using ((select auth.uid()) = user_id);
create index if not exists agreement_acceptances_user on public.agreement_acceptances (user_id, accepted_at desc);
