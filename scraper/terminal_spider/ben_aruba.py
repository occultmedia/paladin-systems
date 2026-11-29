"""
Ben Real Estate Aruba (https://benarubarealestate.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt blocks only /bckpnl/ and protected
uploads. The site's Terms & Conditions (a PDF) cover client brokerage
agreements and say nothing about the website or automated collection; the
footer says "All rights reserved".

How the site is built (checked 28 November 2026):

  * October CMS, rendered on the server: the HTTP engine reads it.
  * The index is the sitemap (/sitemap.xml): every /sale/<slug> page (52 on
    28 Nov 2026). /rent/ pages are rentals and are left out; the /sale page
    itself shows only 12 cards.
  * A listing page, as text: the title, "<Type> / <Status>" ("Penthouse /
    For Sale"), the price "AWG 4,984,000 | $2,800,000", then facts as short
    lines ("3 Beds", "3.5 Baths", "Pool", "199 Sq Mt"), the description up
    to "Request a Showing", and the agent after the form (name, phone, e-mail).
  * No map pin on the page (the site's map loads them by script): the
    district comes from the title or description ("in the heart of Palm Beach").
  * og:image is the main photo (1200 x 630).
"""

from __future__ import annotations

import re
from typing import Any

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_number

SITE = "https://benarubarealestate.com"
SALE = re.compile(r"^https://benarubarealestate\.com/sale/[^/?#]+$")
TYPE_STATUS = re.compile(r"^(?P<type>[A-Za-z /&-]+?)\s*/\s*(?P<status>for sale|sold|under contract|sale in progress|pending|reserved|on hold|for rent|rented|new development)$", re.I)
PRICE = re.compile(r"(?:AWG|Afl\.?)\s*[\d.,]+\s*\|\s*\$\s*[\d.,]+|\$\s*[\d.,]{5,}", re.I)
POOL_SHARED = re.compile(r"\b(?:shared|communal|community|common|outdoor)\s+(?:swimming\s+)?pools?|three outdoor swimming pools|\bpools,", re.I)


def kind_of(raw_type: str, title: str) -> str:
    t = f"{raw_type} {title}".lower()
    if re.search(r"\b(land|lot|plot)\b", raw_type.lower()):
        return "Land"
    if re.search(r"commercial|office|business|retail|warehouse", raw_type.lower()):
        return "Commercial"
    if re.search(r"penthouse", t):
        return "Penthouse"
    if re.search(r"town ?house|duplex", t):
        return "Townhouse"
    if re.search(r"condo|apartment|unit|studio|residence", raw_type.lower()) or re.search(r"\b(condo|condominiums?|unit|apartment|studio)\b", t):
        return "Condo"
    return "House"


class BenArubaSpider(BaseSpider):
    agency_id = "ben-aruba"
    agency_name = "Ben Real Estate Aruba"
    website = SITE
    logo_url = None
    start_urls = [f"{SITE}/sitemap.xml"]
    min_delay = 4.0

    async def prepare(self) -> None:
        page = await self.load(f"{SITE}/about")
        if page is not None:
            logo = page.attr('a.navbar-brand img, header img[src*="logo" i], img[alt*="logo" i]', "src")
            if logo:
                self.logo_url = self.absolute(logo)

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        locs = [l.strip() for l in re.findall(r"<loc>([^<]+)</loc>", page.html)]
        return [{"source_url": l} for l in dict.fromkeys(locs) if SALE.match(l)]

    def next_page_url(self, page: Doc) -> str | None:
        return None

    @staticmethod
    def _lines(page: Doc) -> list[str]:
        for tag in page.node.select("script, style, svg, noscript, nav, header"):
            tag.decompose()
        return [l.strip() for l in page.node.get_text("\n").split("\n") if l.strip()]

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        og_title = page.attr('meta[property="og:title"]', "content") or ""
        title = clean(re.sub(r"\s*\|\s*Ben Real Estate Agency\s*$", "", og_title)) or None
        photo = page.attr('meta[property="og:image"]', "content")
        lines = self._lines(page)

        ts = next((m for m in (TYPE_STATUS.match(l) for l in lines) if m), None)
        if not ts:
            return {"skip": "no type / status line"}
        raw_type, status_text = ts.group("type").strip(), ts.group("status").strip().lower()
        if "rent" in status_text:
            return {"skip": f"status {status_text}"}
        start = lines.index(ts.group(0)) if ts.group(0) in lines else 0
        price_text = next((l for l in lines[start : start + 4] if PRICE.search(l)), None)
        if not price_text:
            return {"skip": "no price"}
        usd = re.search(r"\$\s*([\d.,]+)", price_text)

        facts: dict[str, str] = {}
        i = lines.index(price_text) + 1
        while i < len(lines) and len(lines[i]) <= 24:
            l = lines[i]
            m = re.match(r"^(lot\s+)?([\d.,]+)\s*(beds?|baths?|sq\.?\s*mt|sq\.?\s*m|m2|m²|sq\.?\s*ft)\b", l, re.I)
            if m:
                key = m.group(3).lower()
                key = "beds" if key.startswith("bed") else "baths" if key.startswith("bath") else ("lot_" if m.group(1) else "") + ("sqft" if "ft" in key else "m2")
                facts.setdefault(key, m.group(2))
                i += 1
                continue
            if l.lower() in ("pool", "private pool", "shared pool"):
                facts["pool"] = l
            i += 1
        end = lines.index("Request a Showing") if "Request a Showing" in lines else min(len(lines), i + 30)
        text = "\n".join(lines[i:end]).strip()

        kind = kind_of(raw_type, title or "")
        is_land, is_unit = kind == "Land", kind in ("Condo", "Penthouse")
        size = parse_number(facts.get("m2")) or ((parse_number(facts.get("sqft")) or 0) / 10.7639 or None)
        lot_size = parse_number(facts.get("lot_m2")) or ((parse_number(facts.get("lot_sqft")) or 0) / 10.7639 or None)
        built = None if is_land else size
        lot = (lot_size or size) if is_land else lot_size
        m = re.search(r"([\d.,]+)\s*(?:sq\.?\s*m(?:t|eters?)?|m2|m²)\s*(?:of\s+)?(?:lot|land|plot|property)", text, re.I)
        if m and not is_unit and not is_land:
            lot = parse_number(m.group(1))

        # agent: the three lines after the form's SUBMIT button
        agent = None
        if "SUBMIT" in lines:
            j = lines.index("SUBMIT") + 1
            block = list(dict.fromkeys(lines[j : j + 7]))
            name = block[0] if block and not re.search(r"[@\d(]", block[0]) else None
            phone = next((b for b in block if re.match(r"^\(?\+?\d[\d\s()-]{6,}$", b)), None)
            mail = next((b for b in block if "@" in b), None)
            if name:
                agent = {"name": clean(name), "title": None, "phone": clean(phone), "email": clean(mail), "photo": None, "profile_url": None}

        pool = ""
        if not is_land and (facts.get("pool") or re.search(r"\bpool\b", text, re.I)):
            pool = "Shared pool" if is_unit or POOL_SHARED.search(text) else "Private pool"
        status = "Sold" if "sold" in status_text else "Under contract" if re.search(r"contract|progress|pending|reserved|hold", status_text) else "For sale"
        return {
            "source_url": card["source_url"],
            "source_listing_id": card["source_url"].rsplit("/", 1)[-1],
            "raw_title": title,
            "raw_address": title,
            "raw_district": None,  # not on the page: the normaliser reads it from the title or text
            "raw_price": parse_number(usd.group(1)) if usd else None,
            "raw_currency": "USD",
            "price_text": price_text,
            "raw_beds": None if is_land or kind == "Commercial" else (int(parse_number(facts["beds"])) if facts.get("beds") else (0 if re.search(r"\bstudio\b", title or "", re.I) else None)),
            "raw_baths": None if is_land or kind == "Commercial" else parse_number(facts.get("baths")),
            "raw_property_type": kind,
            "raw_status": status,
            "raw_built_area": f"{built:.0f} m²" if built else None,
            "raw_lot_area": f"{lot:.0f} m²" if lot else None,
            "raw_tenure": None,
            "raw_description": text or None,
            "raw_agent": agent,
            "raw_photos": [photo] if photo else [],
            "raw_lat": None,
            "raw_lng": None,
            "extra": {"type": raw_type, "status_label": status_text, "facts": facts, "features": {"pool": "Yes", "pool type": pool} if pool else {}},
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return False
