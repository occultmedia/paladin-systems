"""
HKG Real Estate Aruba (https://hkgrealestatearuba.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt allows everything but /wp-admin/;
the site has no terms or privacy page.

How the site is built (checked 28 November 2026): WordPress with the Houzez
theme, like Weichert and ID Realty, so the Weichert spider reads it through
the public REST API (/wp-json/wp/v2/properties, more than 100 properties,
paged). Statuses: For Sale, Sale in Progress and On Hold (under contract),
Sold; For Rent and Rented are skipped (for-sale listings only).
"""

from __future__ import annotations

from .weichert_aruba import WeichertArubaSpider

SITE = "https://hkgrealestatearuba.com"


class HkgArubaSpider(WeichertArubaSpider):
    agency_id = "hkg-aruba"
    agency_name = "HKG Real Estate Aruba"
    website = SITE
    logo_url = f"{SITE}/wp-content/uploads/2024/08/imgi_239_original-logo-2048x1447-1-e1777414110577.png"
    api = f"{SITE}/wp-json/wp/v2"
    placeholder_photo = "favicon.png"
    start_urls = [f"{SITE}/wp-json/wp/v2/properties?per_page=100&page=1"]
    min_delay = 4.0
