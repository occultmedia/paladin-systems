"""
Alto Vista Real Estate Aruba (https://altovistarealestate.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt (Yoast) allows everything. The
privacy policy is WordPress's standard text with nothing on automated
collection; the footer says "All rights reserved". Same position as
Coldwell Banker and C&C.

How the site is built (checked 28 November 2026):

  * WordPress with the WPL real-estate plugin: plain HTML, the HTTP engine reads it.
  * The index is the For Sale page, 24 listings a page, paged with
    /for-sale/?wplpage=N (4 pages, 91 listings on 28 Nov 2026). It holds
    live and sold sales; each card and page carries a tag (Sold, Sale in
    progress, Reduced).
  * A listing page (/properties/<id>-<slug>/) has "Basic Details" as
    "Label :" / value lines: Property Type, Listing Type, Listing ID,
    Price, Rooms, Bathrooms, Square Footage (m²), Lot Area (m²); "Location"
    and "Street" lines; the description; og:image (the main photo); and the
    map pin in its script: markers15 = [{"googlemap_lt":12.45,"googlemap_ln":-69.94,...}].

Selectors used
--------------
Index:    a[href*="/properties/<id>-"]          the listing links (deduplicated)
          div.wpl-listing-tag                  the card's tag
Listing:  div.wpl-listing-tag                  Sold / Sale in progress / Reduced
          the text lines "Label :" then value  Basic Details and Address Map
          meta[property="og:image"]             main photo
          "googlemap_lt" / "googlemap_ln"       pin
"""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import parse_qs, urlparse

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_int, parse_number

SITE = "https://altovistarealestate.com"
LISTING = re.compile(r"^https://altovistarealestate\.com/properties/(\d+)-[^/?#]+/?$")
PIN_LAT = re.compile(r'"googlemap_lt"\s*:\s*(-?\d{1,2}\.\d+)')
PIN_LNG = re.compile(r'"googlemap_ln"\s*:\s*(-?\d{1,3}\.\d+)')
POOL_SHARED = re.compile(r"\b(?:shared|communal|community|common)\s+(?:swimming\s+)?pools?|\bpools,", re.I)
POOL_PRIVATE = re.compile(r"\b(?:private|own|plunge|infinity)\s+(?:swimming\s+)?pool\b|\bswimming pool\b", re.I)


def kind_of(raw_type: str, title: str) -> str | None:
    t = f"{raw_type} {title}".lower()
    rt = raw_type.lower()
    if "land" in rt or "lot" in rt or "plot" in rt:
        return "Land"
    if "commercial" in rt or "office" in rt or "business" in rt or "retail" in rt:
        return "Commercial"
    if "condo" in rt and ("town" in rt or "villa" in rt):
        # the site's combined category "Condo's / Town Houses / Villa's": the title says which
        name = title.lower()
        if re.search(r"\b(town ?house|duplex)\b", name):
            return "Townhouse"
        if re.search(r"\b(villa|house|home)\b", name) and not re.search(r"\b(condo|apartment|unit|residences?|studio|penthouse)\b", name):
            return "House"
        return "Condo"
    if "town" in rt or "duplex" in rt:
        return "Townhouse"
    if any(w in rt for w in ("condo", "apartment", "penthouse", "studio", "unit")):
        return "Condo"
    if any(w in rt for w in ("house", "villa", "home", "residential", "family")):
        return "House"
    if re.search(r"\b(land|lot|plot)\b", t):
        return "Land"
    return "House" if rt else None


class AltoVistaArubaSpider(BaseSpider):
    agency_id = "altovista-aruba"
    agency_name = "Alto Vista Real Estate Aruba"
    website = SITE
    # the header logo (the "AAR-logo" images on the site are the Aruban Realtors association's, not theirs)
    logo_url = f"{SITE}/wp-content/uploads/2020/01/realestate-aruba.png"
    start_urls = [f"{SITE}/for-sale/"]
    min_delay = 4.0

    # ── index: the For Sale pages ────────────────────────────────────────

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        out: dict[str, dict[str, Any]] = {}
        for a in page.all('a[href*="/properties/"]'):
            href = self.absolute(a.own_attr("href"))
            if not href:
                continue
            url = href.split("#", 1)[0].split("?", 1)[0]
            if not url.endswith("/"):
                url += "/"
            m = LISTING.match(url)
            if m and url not in out:
                out[url] = {"source_url": url, "listing_id": m.group(1)}
        return list(out.values())

    def next_page_url(self, page: Doc) -> str | None:
        here = getattr(self, "_current_index", "") or f"{SITE}/for-sale/"
        cur = int((parse_qs(urlparse(here).query).get("wplpage") or ["1"])[0])
        total = re.search(r"wpl_listing_total_pages\s*=\s*(\d+)", page.html)
        if total and cur < int(total.group(1)):
            return f"{SITE}/for-sale/?wplpage={cur + 1}"
        return None

    async def load(self, url: str):  # remember which index page is open (its page number)
        if "/for-sale/" in url:
            self._current_index = url
        return await super().load(url)

    # ── listing page ─────────────────────────────────────────────────────

    @staticmethod
    def _lines(page: Doc) -> list[str]:
        for tag in page.node.select("script, style, svg, noscript"):
            tag.decompose()
        return [l.strip() for l in page.node.get_text("\n").split("\n") if l.strip()]

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        html = page.html
        tags = [t.lower() for t in page.texts("div.wpl-listing-tag")]
        lat_m, lng_m = PIN_LAT.search(html), PIN_LNG.search(html)
        photo = page.attr('meta[property="og:image"]', "content")
        lines = self._lines(page)

        facts: dict[str, str] = {}
        for i, l in enumerate(lines[:-1]):
            m = re.match(r"^([A-Za-z][A-Za-z /]{1,30}?)\s*:$", l)
            if m and m.group(1).lower() not in facts:
                facts[m.group(1).strip().lower()] = lines[i + 1]

        listing_type = (facts.get("listing type") or "").lower()
        if listing_type and "sale" not in listing_type:
            return {"skip": f"listing type {listing_type}"}
        title = clean(page.text("h1") or (lines[lines.index("Google Map") + 1] if "Google Map" in lines and lines.index("Google Map") + 1 < len(lines) else None))
        if not title:
            self._miss("title")
        if re.search(r"cura[cç]ao|bonaire|sint maarten|st\.? maarten", f"{title or ''} {facts.get('location') or ''}", re.I):
            return {"skip": "not in Aruba"}  # e.g. "Laman Resort in Curacao at Jan Thiel"
        price_text = facts.get("price") or ""
        if not re.search(r"\d", price_text):
            return {"skip": f"no price ({price_text or 'none'})"}
        raw_type = facts.get("property type") or ""
        kind = kind_of(raw_type, title or "")
        if not kind:
            return {"skip": "no property type"}
        is_land, is_unit = kind == "Land", kind == "Condo"

        built = parse_number(facts.get("square footage"))
        lot = parse_number(facts.get("lot area"))
        if built is not None and built < 10:
            built = None
        if lot is not None and lot < 10:
            lot = None
        if is_land:
            built = None
        elif is_unit and lot and built and abs(lot - built) < 2:
            lot = None
        beds = None if is_land else parse_int(facts.get("bedrooms") or facts.get("rooms"))
        if not is_land and beds == 0 and kind in ("House", "Townhouse"):
            beds = None  # "Rooms : 0" on a house means not stated
        if kind == "Commercial":
            beds = None
        baths = None if is_land or kind == "Commercial" else parse_number(facts.get("bathrooms"))
        if baths == 0:
            baths = None

        # description: the text block before "Address Map"
        text = ""
        if "Address Map" in lines:
            end = lines.index("Address Map")
            start = next((i + 1 for i in range(end - 1, -1, -1) if lines[i] in ("Description", "Property Description", "Overview")), None)
            body = lines[start:end] if start is not None else lines[max(0, end - 25):end]
            text = "\n".join(b for b in body if not re.match(r"^(contact us today|call alto vista)", b, re.I))

        status = "Sold" if any("sold" in t for t in tags) else "Under contract" if any(re.search(r"sale in progress|under contract|pending|reserved|on hold", t) for t in tags) else "For sale"
        pool = ""
        if not is_land:
            if POOL_SHARED.search(text) or (is_unit and re.search(r"\bpools?\b", text, re.I)):
                pool = "Shared pool"
            elif POOL_PRIVATE.search(text):
                pool = "Private pool"
        # the Location field is sometimes a phrase ("Along an asphalt road"): keep it only when it names a known place,
        # else leave the district to the map pin
        from .normalise import DISTRICT_ALIASES, DISTRICT_CENTERS, distance_m

        places = [*DISTRICT_ALIASES, *(n.lower() for n in DISTRICT_CENTERS)]
        area = None
        for raw_area in (facts.get("location"), facts.get("neighborhood"), facts.get("street"), title, text[:600]):
            low = (raw_area or "").lower()
            hit = next((p for p in places if re.search(rf"\b{re.escape(p)}\b", low)), None)
            if hit:
                area = hit
                break

        # The site's pin is sometimes a placeholder (three listings in Malmok, Oranjestad and
        # Eagle Beach share one point near Santa Cruz): drop a pin far from the place it names.
        lat = float(lat_m.group(1)) if lat_m else None
        lng = float(lng_m.group(1)) if lng_m else None
        if lat is not None and lng is not None and area:
            district = DISTRICT_ALIASES.get(area) or next((n for n in DISTRICT_CENTERS if n.lower() == area), None)
            centre = DISTRICT_CENTERS.get(district or "")
            if centre and distance_m(lat, lng, *centre) > 5000:
                self._miss("pin far from its district")
                lat, lng = None, None
        return {
            "source_url": card["source_url"],
            "source_listing_id": facts.get("listing id") or card.get("listing_id"),
            "raw_title": title,
            "raw_address": facts.get("street") or title,
            "raw_district": area,
            "price_text": price_text,
            "raw_currency": "USD" if "$" in price_text else None,
            "raw_beds": beds,
            "raw_baths": baths,
            "raw_property_type": kind,
            "raw_status": status,
            "raw_built_area": f"{built:.0f} m²" if built else None,
            "raw_lot_area": f"{lot:.0f} m²" if lot else None,
            "raw_tenure": None,  # read from the text by the normaliser
            "raw_description": text or None,
            "raw_agent": None,  # the site lists the office, not an agent per listing
            "raw_photos": [photo] if photo else [],
            "raw_lat": lat,
            "raw_lng": lng,
            "extra": {"tags": tags, "facts": facts, "type": raw_type, "features": {"pool": "Yes", "pool type": pool} if pool else {}},
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return False
