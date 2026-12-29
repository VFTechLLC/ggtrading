-- GG Trading: members can edit their own display name from the account page.
-- Run with `npx supabase db push` (or paste into the SQL editor). Row level security already limits it to their own row.
grant update (full_name) on public.profiles to authenticated;
