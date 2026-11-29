-- Auction pins placed by hand by the team (scraper/terminal_spider/notary/pin.py):
-- pin_source 'manual', shown as exact; the nightly run keeps them while the address stays the same.
-- (Mapbox has no street-level data for Aruba, checked 29 November 2026.)
alter table public.notary_auctions drop constraint if exists notary_auctions_pin_source_check;
alter table public.notary_auctions add constraint notary_auctions_pin_source_check
  check (pin_source in ('mapbox', 'listing', 'manual', 'area', 'district'));
