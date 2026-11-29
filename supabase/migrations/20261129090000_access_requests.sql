-- Launch without a payment system (29 November 2026): people request access,
-- get an e-mail with the payment details, and are let in once they have paid.
--
-- access_requests  what the request-access form sends. Anyone may add one;
--                  nobody can read them through the API (the team reads them
--                  in the Supabase dashboard, the service role approves).
-- is_member()      the account has been let in: app_metadata.access = 'member'
--                  (written only by the server, see src/lib/plan.ts), or Pro.
-- Auctions move out of Pro into their own tab for every member.

create table if not exists public.access_requests (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  full_name     text not null check (char_length(full_name) between 2 and 120),
  email         text not null check (char_length(email) between 5 and 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role          text not null check (role in ('Agent', 'Brokerage', 'Investor')),  -- the app's roles (lib/auth.ts)
  company       text check (char_length(company) <= 160),
  heard_from    text not null check (char_length(heard_from) between 2 and 60),
  heard_other   text check (char_length(heard_other) <= 200),
  phone         text check (char_length(phone) <= 40),
  plan          text not null default 'standard' check (plan = 'standard'),
  billing       text not null default 'monthly' check (billing in ('monthly', 'yearly')),
  status        text not null default 'new' check (status in ('new', 'emailed', 'paid', 'approved', 'declined')),
  emailed_at    timestamptz,
  approved_at   timestamptz,
  user_id       uuid references auth.users (id) on delete set null,
  notes         text,
  constraint company_unless_investor check (role = 'Investor' or char_length(coalesce(company, '')) >= 2)
);

create index if not exists access_requests_email_idx on public.access_requests (lower(email));
create index if not exists access_requests_status_idx on public.access_requests (status, created_at desc);

alter table public.access_requests enable row level security;

-- the form may only add a fresh request; it cannot read, change or approve one
create policy "Anyone can request access" on public.access_requests
  for insert to anon, authenticated
  with check (status = 'new' and plan = 'standard' and emailed_at is null and approved_at is null and user_id is null and notes is null);

grant insert on public.access_requests to anon, authenticated;

create or replace function public.is_member()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'access') = 'member', false) or public.is_pro()
$$;

-- auctions: every member, no longer Pro only
drop policy if exists "Pro members read auctions" on public.notary_auctions;
drop policy if exists "Pro members read auction changes" on public.notary_auction_events;
drop policy if exists "Pro members track auctions" on public.tracked_auctions;
create policy "Members read auctions" on public.notary_auctions for select to authenticated using (public.is_member());
create policy "Members read auction changes" on public.notary_auction_events for select to authenticated using (public.is_member());
create policy "Members track auctions" on public.tracked_auctions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());

-- the accounts made before access requests (22 Nov 2026, while sign-up was tested) stay members
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"access": "member"}'::jsonb
where created_at < '2026-11-29';
