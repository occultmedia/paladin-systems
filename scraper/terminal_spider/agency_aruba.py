"""
The Agency Aruba (https://theagencyaruba.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt allows everything. The terms forbid
copying the photos, text or listing data for use elsewhere and running
automated software over the site; the user confirmed on 29 November 2026 that
they have The Agency's permission.

How the site is built (checked 29 November 2026):

  * October CMS, rendered on the server: the HTTP engine reads it.
  * The index is the map view, /listings?view=map: one page whose map holds
    every listing for sale (79 on 29 Nov 2026) as JSON in data-points: the
    agency's own pin, the place ("Eagle Beach"), the price ("USD 1,630,000"
    or "Sold"), beds, baths, size and the listing page. Rentals are on a sister
    site (Prima Casa) and are not here.
  * The map's type is only residential / commercial / land; the category
    pages (/listings?property_type=house, condominium, development,
    commercial, apartment_complex, land_freehold) say which listing is which.
  * A listing page, as text: breadcrumb "Home / For sale / <place> / <name>",
    the status badge, "<place>, Aruba", "USD 1,630,000", facts as label/value
    lines ("Bedrooms 2", "Bathrooms 3", "Build up 1,695 ft² 158 m²",
    "Lot size 131,007 ft² 12,171 m²"), the description after "About this
    property", then "Your agent" (name, languages, phone, e-mail).
  * Every listing is named "CASA <name>" (the agency's own house style);
    that word is dropped from the title. Sold models keep their page with
    "Sold" in place of the price, and are skipped (nothing to compare).
  * og:image is the main photo (1200 x 630). The logo is inline SVG, so the
    site's touch icon stands in for it.
"""

from __future__ import annotations

import html
import json
import re
from typing import Any

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_number

SITE = "https://theagencyaruba.com"
MAP = f"{SITE}/listings?view=map"
CATEGORIES = {
    "house": "House",
    "condominium": "Condo",
    "development": None,  # new-build units and houses: the kind comes from the listing
    "commercial": "Commercial",
    "apartment_complex": "Commercial",  # a whole income building
    "land_freehold": "Land",
}
UNDER_CONTRACT = re.compile(r"under (?:contract|offer)|sale (?:pending|in progress)|pending|reserved|on hold", re.I)
POOL_SHARED = re.compile(r"\b(?:shared|communal|community|common|resort|outdoor)\s+(?:style\s+)?(?:swimming\s+)?pools?|\bswimming pool, fitness|amenities", re.I)


def clean_title(name: str) -> str:
    """'CASA The Reef Unit 7A' -> 'The Reef Unit 7A'; 'Casa The Reef Unit 2B' -> 'The Reef Unit 2B'; 'Casa Verde' stays."""
    t = re.sub(r"\s*\bSOLD OUT\b\s*", " ", name).strip()
    t = re.sub(r"^CASA\s+", "", t)
    t = re.sub(r"^Casa\s+(?=The\s)", "", t)
    return clean(t) or name


def kind_of(category: str | None, map_type: str, title: str, has_lot: bool, text: str = "") -> str:
    t = title.lower()
    head = text[:200].lower()  # the description's headline: "Modern 4-Bedroom Home in Scenic Paradera"
    kind = CATEGORIES.get(category or "")
    if not kind:
        if map_type == "land":
            kind = "Land"
        elif map_type == "commercial":
            kind = "Commercial"
        elif re.search(r"town ?house|duplex", f"{t} {head}"):
            kind = "Townhouse"
        elif re.search(r"\b(villa|house|home)\b", t):
            kind = "House"
        elif re.search(r"\b(unit|condo'?s?|apartment|studio|building|penthouse|residence|boutique)\b|\(\d-\d", t):
            kind = "Condo"
        elif re.search(r"\b(condo|condominium|apartment|studio|penthouse)\b", head):
            kind = "Condo"
        elif re.search(r"\b(villa|house|home)\b", head):
            kind = "House"
        else:
            kind = "House" if has_lot else "Condo"
    if kind in ("House", "Condo") and re.search(r"town ?house|duplex", t):
        return "Townhouse"
    if kind == "Condo" and "penthouse" in t:
        return "Penthouse"
    return kind


class AgencyArubaSpider(BaseSpider):
    agency_id = "agency-aruba"
    agency_name = "The Agency Aruba"
    website = SITE
    logo_url = f"{SITE}/themes/agency/assets/images/apple-touch-icon.png"
    start_urls = [MAP]
    min_delay = 4.0

    def __init__(self, *a: Any, **kw: Any) -> None:
        super().__init__(*a, **kw)
        self.category: dict[str, str] = {}

    async def prepare(self) -> None:
        """Which category page lists each listing (the map only says residential / commercial / land)."""
        for cat in CATEGORIES:
            url: str | None = f"{SITE}/listings?property_type={cat}"
            seen: set[str] = set()
            while url and url not in seen and len(seen) < 10:
                seen.add(url)
                page = await self.load(url)
                if page is None:
                    break
                links = set(re.findall(r'href="(https://theagencyaruba\.com/property/[^"#?]+)"', page.html))
                for link in links:
                    self.category.setdefault(link.rstrip("/"), cat)
                nxt = re.search(rf'href="([^"]*property_type={cat}&(?:amp;)?page={len(seen) + 1})"', page.html)
                url = html.unescape(nxt.group(1)) if nxt and links else None

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        m = re.search(r'data-points="([^"]*)"', page.html)
        if not m:
            self._miss("map points")
            return []
        cards = []
        for p in json.loads(html.unescape(m.group(1))):
            url = (p.get("url") or "").rstrip("/")
            if not url.startswith(f"{SITE}/property/") or p.get("silent"):
                continue
            cards.append({
                "source_url": url,
                "ref": p.get("ref"),
                "name": p.get("name"),
                "place": p.get("place"),
                "price": p.get("price"),
                "map_type": p.get("type"),
                "lat": p.get("lat"),
                "lng": p.get("lng"),
                "beds": p.get("beds"),
                "baths": p.get("baths"),
                "size": p.get("size"),
            })
        return cards

    def next_page_url(self, page: Doc) -> str | None:
        return None  # the map holds every listing

    @staticmethod
    def _lines(page: Doc) -> list[str]:
        for tag in page.node.select("script, style, svg, noscript"):
            tag.decompose()
        return [l.strip() for l in page.node.get_text("\n").split("\n") if l.strip()]

    @staticmethod
    def _m2_after(lines: list[str], label: str) -> float | None:
        """'Build up', '1,695 ft²', '158 m²' -> 158."""
        if label not in lines:
            return None
        i = lines.index(label)
        for l in lines[i + 1 : i + 4]:
            m = re.match(r"^([\d.,]+)\s*m²$", l)
            if m:
                return parse_number(m.group(1))
        return None

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        url = card["source_url"]
        name = clean(page.attr('meta[property="og:title"]', "content")) or card.get("name") or ""
        title = clean_title(name)
        photo = page.attr('meta[property="og:image"]', "content")
        lines = self._lines(page)

        # the header: "<name>", "<status badge>", ..., "<place>, Aruba", "USD 1,630,000"
        try:
            head = lines.index("Home")
        except ValueError:
            return {"skip": "no breadcrumb"}
        where = next((i for i in range(head, min(len(lines), head + 40)) if lines[i].endswith(", Aruba")), None)
        if where is None:
            return {"skip": "no place line"}
        badge = lines[head + 7] if len(lines) > head + 7 else ""
        price_line = lines[where + 1] if where + 1 < len(lines) else ""
        usd = re.match(r"^USD\s*([\d.,]+)$", price_line)
        if not usd and UNDER_CONTRACT.search(price_line):
            # "· Sale In Progress" / "· Under Contract" takes the price's place; the map keeps the price
            badge = price_line
            usd = re.match(r"^USD\s*([\d.,]+)$", (card.get("price") or "").strip())
            price_line = card.get("price") or price_line
        if not usd:
            return {"skip": f"no price ({price_line or 'none'})"}  # a sold model shows "Sold"

        facts: dict[str, str] = {}
        for label in ("Bedrooms", "Bathrooms"):
            if label in lines[where:]:
                v = lines[lines.index(label, where) + 1]
                if re.match(r"^[\d.]+$", v):
                    facts[label.lower()] = v
        built = self._m2_after(lines, "Build up")
        lot = self._m2_after(lines, "Lot size")

        start = next((i + 3 for i in range(where, len(lines) - 2) if lines[i : i + 3] == ["About", "this", "property"]), None)
        end = lines.index("Your agent") if "Your agent" in lines else None
        text = "\n".join(lines[start:end]).strip() if start and end and end > start else ""
        text = re.sub(r"\n\.$", ".", text)

        agent = None
        if end is not None:
            block = lines[end + 1 : end + 6]
            agent_name = block[0] if block and not re.search(r"[@\d]", block[0]) else None
            phone = next((b for b in block if re.match(r"^\+?[\d\s()-]{7,}$", b)), None)
            mail = next((b for b in block if re.match(r"^[^@\s]+@[^@\s]+$", b)), None)
            # a named agent (often two) shows only the name; the e-mail is in its mailto: link
            tail = page.html[page.html.find("Your agent"):][:4000]
            if not mail and (m := re.search(r'href="mailto:([^"?]+)', tail)):
                mail = m.group(1)
            if not phone and (m := re.search(r'href="tel:([^"]+)', tail)):
                phone = m.group(1)
            if agent_name:
                agent = {"name": clean(agent_name), "title": None, "phone": clean(phone), "email": clean(mail), "photo": None, "profile_url": None}

        kind = kind_of(self.category.get(url), card.get("map_type") or "", title, bool(lot), text)
        is_land, is_unit = kind == "Land", kind in ("Condo", "Penthouse")
        if is_land:
            lot, built = lot or built, None
        elif is_unit:
            lot = None
        beds = facts.get("bedrooms")
        pool = ""
        if not is_land and re.search(r"\bpool\b", text, re.I):
            pool = "Shared pool" if is_unit or POOL_SHARED.search(text) else "Private pool"
        lat, lng = card.get("lat"), card.get("lng")
        if not (isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and 12.3 < lat < 12.7 and -70.1 < lng < -69.8):
            lat = lng = None
            self._miss("pin")
        place = clean(card.get("place")) or clean(lines[where].removesuffix(", Aruba"))
        return {
            "source_url": url,
            "source_listing_id": card.get("ref") or url.rsplit("/", 1)[-1],
            "raw_title": title,
            "raw_address": title,
            "raw_district": place,
            "raw_price": parse_number(usd.group(1)),
            "raw_currency": "USD",
            "price_text": price_line,
            "raw_beds": None if is_land or kind == "Commercial" else (int(float(beds)) if beds else (0 if re.search(r"\bstudio\b", title, re.I) else None)),
            "raw_baths": None if is_land or kind == "Commercial" else parse_number(facts.get("bathrooms")),
            "raw_property_type": kind,
            "raw_status": "Under contract" if UNDER_CONTRACT.search(badge) else "For sale",
            "raw_built_area": f"{built:.0f} m²" if built else None,
            "raw_lot_area": f"{lot:.0f} m²" if lot else None,
            "raw_tenure": "Property land" if self.category.get(url) == "land_freehold" else None,
            "raw_description": text or None,
            "raw_agent": agent,
            "raw_photos": [photo] if photo else [],
            "raw_lat": lat,
            "raw_lng": lng,
            "extra": {"category": self.category.get(url), "map_type": card.get("map_type"), "badge": badge,
                      "name": name, "features": {"pool": "Yes", "pool type": pool} if pool else {}},
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return (card.get("price") or "").strip().lower() == "sold"
