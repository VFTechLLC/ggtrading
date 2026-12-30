-- Typed-name signature on the Terms of Service (2026-12-29). Run with `npx supabase db push` or paste in the SQL editor.
-- Members agree to the Terms with a tick box and their typed full legal name (terms.signature: "typed-name" in the
-- portal config). The name is saved here next to terms_version and terms_accepted_at: by the site when they sign
-- up or subscribe on a plan's page, and by billing-change-plan when they upgrade. Until this is run the name is
-- not saved; the version and time still are. Row level security already limits a member to their own row.

alter table public.profiles add column if not exists terms_signed_name text;  -- the full legal name typed to sign the Terms; null for acceptances made before this
grant update (terms_signed_name) on public.profiles to authenticated;
