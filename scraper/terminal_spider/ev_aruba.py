"""
Engel & Völkers Aruba (https://www.evrealestate.com/en/shops/aruba) — site-specific code only.

Permission (30 November 2026): robots.txt names ClaudeBot and other AI agents
and blocks /*/properties and /*/shops/*/properties for them (other crawlers may
read /*/properties/our-listings/*). The user has the agency's written
permission to index its listings and asked for Firecrawl.

How the site is built (checked 30 November 2026):

  * Next.js. The shop's listing list (/en/shops/aruba/properties/our-listings)
    is filled in by scripts in the browser, so its HTML has no listing links.
    It is read through Firecrawl (which renders the page) when
    FIRECRAWL_API_KEY is set. Without a key, the listings already indexed are
    re-read (new ones are found only on runs with a key), plus any listing
    URLs passed with --start-url.
  * A listing page is server-rendered and carries the MLS record (RESO field
    names: ListPrice, BedroomsTotal, BathroomsFull/Half, LivingArea,
    LotSizeArea, PropertyType/SubType, StandardStatus, Latitude/Longitude,
    ListAgentFullName, PublicRemarks) in its React data, and an og:image
    (the main photo). The title says "Barcadera, Oranjestad, Santa Cruz, AW |
    Single Family Residence For Sale".
"""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Any
from urllib.parse import unquote

import httpx

from .base import BaseSpider
from .doc import Doc
from .parsing import clean

log = logging.getLogger(__name__)

SITE = "https://www.evrealestate.com"
SHOP = f"{SITE}/en/shops/aruba"
INDEX = f"{SHOP}/properties/our-listings"
LISTING = re.compile(r"/en/shops/aruba/properties/our-listings/[^\"'\s<>?#]*EVAMLS-AM(?:%24|\$)\d+")
FLIGHT = re.compile(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', re.S)
# the listing's schema.org record: "description" is {"cf":"","en":"..."} or a plain string
REMARKS = re.compile(r'"@context":"http://schema.org","@type":\[[^\]]*\],"name":"(?:[^"\\]|\\.)*","description":(?:\{[^{}]*?"en":)?"((?:[^"\\]|\\.)*)"')

TYPES = {
    "single family residence": "House",
    "condominium": "Condo",
    "apartment": "Condo",
    "townhouse": "Townhouse",
    "duplex": "Townhouse",
    "land": "Land",
    "unimproved land": "Land",
    "lot": "Land",
}
STATUS = {"active": "For sale", "coming soon": "For sale", "active under contract": "Under contract", "pending": "Under contract", "closed": "Sold"}


def canonical(href: str) -> str:
    """One spelling per listing: absolute, www, '$' encoded as %24, spaces as %20."""
    path = LISTING.search(href)
    url = SITE + (path.group(0) if path else href)
    return url.replace("$", "%24").replace(" ", "%20")


def flight_text(html: str) -> str:
    return "".join(json.loads(f'"{c}"') for c in FLIGHT.findall(html))


def remarks(text: str) -> str | None:
    m = REMARKS.search(text)
    return json.loads(f'"{m.group(1)}"').strip() or None if m else None


def listing_object(html: str, text: str | None = None) -> dict[str, Any] | None:
    """The MLS record in the page's React data ("propertyData":{"listing":{...}})."""
    text = flight_text(html) if text is None else text
    i = text.find('"propertyData":{"listing":')
    if i < 0:
        return None
    try:
        obj, _ = json.JSONDecoder().raw_decode(text, i + len('"propertyData":{"listing":'))
    except ValueError:
        return None
    return obj if isinstance(obj, dict) else None


def area(value: Any, units: str | None) -> str | None:
    if not isinstance(value, (int, float)) or value <= 0:
        return None
    if units and "feet" in units.lower():
        value = value * 0.092903
    elif 0 < value < 20 and round(value * 1000) == value * 1000 and value != int(value):
        value = value * 1000  # "1.095" typed with a European thousands point: 1,095 m² (the text says so)
    return f"{value:.0f} m²"


class EvArubaSpider(BaseSpider):
    agency_id = "ev-aruba"
    agency_name = "Engel & Völkers Aruba"
    website = SHOP
    logo_url = "https://images.ctfassets.net/3g4b24b0tvoz/5qkuYDtb7zWBJLlKP5r75K/98bd3d7b4f25d5dc20c747cfd8dfcfcd/EV_Logo_RGB_R__3_.png"
    start_urls = [INDEX]
    min_delay = 4.0

    def __init__(self, **kw: Any) -> None:
        super().__init__(**kw)
        self.source_website = "evrealestate.com"

    async def _load_robots(self) -> None:
        # The site's robots.txt is at the domain root, not under the shop path.
        saved, self.website = self.website, SITE
        try:
            await super()._load_robots()
        finally:
            self.website = saved

    # ---- the listing list ------------------------------------------------

    async def _firecrawl_links(self) -> list[str] | None:
        key = os.environ.get("FIRECRAWL_API_KEY")
        if not key:
            return None
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                r = await client.post(
                    "https://api.firecrawl.dev/v2/scrape",
                    headers={"Authorization": f"Bearer {key}"},
                    json={"url": INDEX, "formats": ["links"], "waitFor": 5000, "maxAge": 0},
                )
                r.raise_for_status()
                links = (r.json().get("data") or {}).get("links") or []
        except Exception as exc:  # noqa: BLE001
            log.warning("[%s] Firecrawl could not read the listing list (%s); re-reading known listings", self.agency_id, exc)
            self.stats.index_failures += 1
            return None
        return links

    async def _collect_cards(self) -> list[dict[str, Any]]:
        urls: list[str] = []
        given = [u for u in self.start_urls if LISTING.search(u)]
        urls += [canonical(u) for u in given]
        links = await self._firecrawl_links()
        if links is not None:
            found = [canonical(l) for l in links if LISTING.search(unquote(l).replace("$", "%24")) or LISTING.search(l)]
            log.info("[%s] %s (via Firecrawl): %s listings", self.agency_id, INDEX, len(set(found)))
            urls += found
        else:
            if not given:
                log.warning("[%s] FIRECRAWL_API_KEY not set: new listings are not found tonight, known ones are re-read", self.agency_id)
            urls += [u for u in (await self._previous_rows())]
        return [{"source_url": u} for u in dict.fromkeys(urls)]

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        return [{"source_url": canonical(m.group(0))} for m in LISTING.finditer(page.html)]

    def next_page_url(self, page: Doc) -> str | None:
        return None

    # ---- a listing page ----------------------------------------------------

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        text = flight_text(page.html)
        li = listing_object(page.html, text)
        if not li:
            self._miss("listing data")
            return {"skip": "no listing data"}
        if li.get("Country") not in (None, "AW") or li.get("CountyOrParish") not in (None, "Aruba"):
            return {"skip": f"not in Aruba ({li.get('Country')})"}
        ptype = (li.get("PropertyType") or "").lower()
        if "lease" in ptype or "rent" in ptype:
            return {"skip": "rental"}

        title = page.text("title") or ""
        place = clean(title.split("|")[0].strip().removesuffix(", AW")) if title else None
        sub = (li.get("PropertySubType") or "").strip()
        kind = TYPES.get(sub.lower()) or ("Commercial" if "commercial" in ptype or "business" in ptype else "Land" if "land" in ptype else "House" if sub else None)
        if kind is None:
            self._miss("type")
        status = STATUS.get((li.get("StandardStatus") or "").lower(), "For sale")

        beds = li.get("BedroomsTotal")
        full = li.get("BathroomsFull") or li.get("BathroomsTotalInteger")
        half = li.get("BathroomsHalf") or 0
        baths = (float(full) + 0.5 * float(half)) if full else None
        built = area(li.get("LivingArea") or li.get("BuildingAreaTotal"), li.get("LivingAreaUnits") or li.get("BuildingAreaUnits"))
        lot = area(li.get("LotSizeArea"), li.get("LotSizeUnits"))
        if kind == "Land":
            beds, baths, built = None, None, None
        elif kind in ("Condo",):
            lot = None

        lat, lng = li.get("Latitude"), li.get("Longitude")
        if not (isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and 12.3 < lat < 12.7 and -70.1 < lng < -69.8):
            lat = lng = None
            self._miss("pin")

        price = li.get("ListPrice")
        photo = page.attr('meta[property="og:image"]', "content")
        agent_name = clean(li.get("ListAgentFullName"))
        features: dict[str, str] = {}
        if li.get("PoolPrivateYN") is True:
            features = {"pool": "Yes", "pool type": "Private pool"}
        return {
            "source_url": card["source_url"],
            "source_listing_id": li.get("ListingId"),
            "raw_title": place,
            "raw_address": place or li.get("UnparsedAddress"),
            "raw_district": None,  # the pin places it
            "raw_price": price if isinstance(price, (int, float)) and price > 0 else None,
            "raw_currency": "USD",
            "price_text": f"USD ${price:,.0f}" if isinstance(price, (int, float)) and price > 0 else None,
            "raw_beds": int(beds) if isinstance(beds, (int, float)) else None,
            "raw_baths": baths,
            "raw_property_type": kind,
            "raw_status": status,
            "raw_built_area": built,
            "raw_lot_area": lot,
            "raw_tenure": None,
            "raw_description": li.get("PublicRemarks") or remarks(text),
            "raw_agent": {"name": agent_name, "title": None, "phone": None, "email": None, "photo": None, "profile_url": None} if agent_name else None,
            "raw_photos": [photo] if photo else [],
            "raw_lat": lat,
            "raw_lng": lng,
            "extra": {
                "mls": li.get("OriginatingSystemName"),
                "subtype": sub or None,
                "on_market": li.get("OnMarketDate"),
                "original_price": li.get("OriginalListPrice"),
                "features": features,
            },
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return False
