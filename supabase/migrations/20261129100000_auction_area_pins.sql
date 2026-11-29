-- Auction pins placed in the neighbourhood the notice's address names (Baseline's own
-- gazetteer, scraper/terminal_spider/gazetteer.py): pin_source 'area', shown as approximate.
alter table public.notary_auctions drop constraint if exists notary_auctions_pin_source_check;
alter table public.notary_auctions add constraint notary_auctions_pin_source_check
  check (pin_source in ('mapbox', 'listing', 'area', 'district'));
