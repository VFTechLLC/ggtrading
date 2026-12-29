-- Typed-name signatures on agreements (2026-12-29). Run with `npx supabase db push` or paste in the Supabase SQL editor.
-- The Custom Training Waiver is signed by ticking its clause boxes and typing a full legal name ("signature":
-- "typed-name" in shared/catalog.json). billing-checkout / billing-change-plan save that name here, next to the
-- version of the text and the time. Run this before deploying those functions: they refuse to sell the plan when
-- the write fails.

alter table public.agreement_acceptances add column if not exists signed_name text;  -- the full legal name the member typed to sign; null for a plain tick-box agreement
