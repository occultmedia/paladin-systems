"""
ID Realty Group Aruba (https://id297.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt allows everything but /wp-admin/.
The terms of use (on /privacy/) allow viewing and copying only "for your own
internal business purposes" and prohibit "any sale, transmission or
redistribution of Site or its content"; the user confirmed on 28 November
2026 that they have ID Realty Group's permission to show its listings.

How the site is built (checked 28 November 2026): WordPress with the Houzez
theme, like Weichert, so the Weichert spider reads it through the same public
REST API (/wp-json/wp/v2/properties, 87 properties on one page). Differences:
  * sold and under-contract are statuses here ("For Sale" + "Sold"), not labels;
  * prices are bare numbers shown as US dollars ("472890.6" -> "$472,891");
  * some pins are the theme's default in Miami, dropped as outside Aruba.
Rentals ("For Rent", "Rented") are skipped: for-sale listings only.
"""

from __future__ import annotations

from .weichert_aruba import WeichertArubaSpider

SITE = "https://id297.com"


class IdRealtyArubaSpider(WeichertArubaSpider):
    agency_id = "idrealty-aruba"
    agency_name = "ID Realty Group Aruba"
    website = SITE
    logo_url = f"{SITE}/wp-content/uploads/2025/05/logo-id297.png"
    api = f"{SITE}/wp-json/wp/v2"
    placeholder_photo = "id297-favicon.png"
    start_urls = [f"{SITE}/wp-json/wp/v2/properties?per_page=100&page=1"]
    min_delay = 4.0
