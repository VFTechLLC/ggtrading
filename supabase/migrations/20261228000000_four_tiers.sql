-- GG Trading: four tiers (Basic, Pro, Elite, Elite Plus). Run once in the Supabase SQL editor of the GG Trading project.
-- Basic keeps the stored id 'free'; this only lets the new 'eliteplus' plan be saved.
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'pro', 'elite', 'eliteplus'));

alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions add constraint subscriptions_plan_check check (plan in ('pro', 'elite', 'eliteplus'));
