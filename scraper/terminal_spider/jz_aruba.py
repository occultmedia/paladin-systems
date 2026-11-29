"""
JZ Realty Aruba (https://jzrealtyaruba.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt allows everything. The terms forbid
republishing, reproducing, copying and redistributing the site's content; the
user confirmed on 29 November 2026 that they have JZ Realty's permission.

How the site is built (checked 29 November 2026): WordPress with the Houzez
theme, like Weichert, ID Realty and HKG, so the Weichert spider reads it
through the public REST API (/wp-json/wp/v2/properties, 328 properties on
29 Nov 2026, paged). Most are new-build units with the status
"Pre-Construction" (Casa Playa, L'Aquila, The Moon, Nanki, Washington
Gardens...): they are for sale. "Reserved" and "Sale On Hold" are under
contract; "For Rent" and "Rented" are skipped (for-sale listings only).
"""

from __future__ import annotations

from .weichert_aruba import WeichertArubaSpider

SITE = "https://jzrealtyaruba.com"


class JzArubaSpider(WeichertArubaSpider):
    agency_id = "jz-aruba"
    agency_name = "JZ Realty Aruba"
    website = SITE
    logo_url = f"{SITE}/wp-content/uploads/2026/04/LOGO-JZ-REALTY.svg"
    api = f"{SITE}/wp-json/wp/v2"
    start_urls = [f"{SITE}/wp-json/wp/v2/properties?per_page=100&page=1"]
    min_delay = 4.0
