-- The nightly AI market report (scraper/terminal_spider/market_report.py): the facts
-- computed from every active listing, and the report Claude writes from them
-- (or a computed one when no API key is set). Members read; the service role writes.
create table if not exists public.market_reports (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  as_of       date not null,
  source      text not null check (source in ('claude', 'computed')),
  model       text,
  facts       jsonb not null,
  report      jsonb not null
);
create index if not exists market_reports_created_idx on public.market_reports (created_at desc);
alter table public.market_reports enable row level security;
create policy "Members read market reports" on public.market_reports for select to authenticated using (public.is_member());
grant select on public.market_reports to authenticated;
