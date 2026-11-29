"""
Noba Real Estate Aruba (https://nobarealestatearuba.com) — site-specific code only.

Terms (read 29 November 2026): robots.txt allows everything but /wp-admin/ and
the grid filter's ajax URLs; the site has no terms, privacy or disclaimer page,
only a footer copyright line. OK to index.

How the site is built (checked 29 November 2026):

  * WordPress (Breakdance, WP Grid Builder). The listings are a "listing" post
    type in the public REST API (/wp-json/wp/v2/listing, 18 on 29 Nov 2026);
    its class_list says buy or rent (listing-category-buy / -rent). The API
    carries no price or facts, so each listing page is read.
  * A listing page, as text: the title, "$ 2,000,000", facts as value/label
    pairs ("2" "bedrooms", "3" "bathrooms", "1" "half bathrooms",
    "183 m²" "build up size", "853 m²" "lot size"), then "Details" and the
    description up to "Are you interested?", then the agent (name, phone; the
    e-mail is hidden by Cloudflare's anti-spam protection and is left out).
  * Status: Noba writes it as the description's first line ("SOLD!!",
    "!!!!!SOLD!!!!!"); only that line is read, so "after being sold out" in
    the text does not count.
  * The type is not stated: it is read from the title and the description.
  * A Google Maps pin (iframe maps?q=lat,lng) and og:image (the main photo).
"""

from __future__ import annotations

import html
import json
import re
from typing import Any

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_number

SITE = "https://nobarealestatearuba.com"
API = f"{SITE}/wp-json/wp/v2/listing?per_page=100"
PIN = re.compile(r"maps\?q=(-?\d{1,2}\.\d{3,}),(-?\d{1,3}\.\d{3,})")
POOL_SHARED = re.compile(r"\b(?:shared|communal|community|common|infinity|resort)\s+(?:style\s+)?(?:swimming\s+)?pools?|pool (?:area|deck)", re.I)


def kind_of(title: str, text: str, has_beds: bool, lot: float | None, built: float | None) -> str:
    t, head = title.lower(), text[:400].lower()
    if (re.search(r"\b(land|lot|plot)\b", t) or re.search(r"\bland for sale\b", head)) and not has_beds:
        return "Land"
    if re.search(r"commercial|office|warehouse|retail", t):
        return "Commercial"
    if re.search(r"town ?house|duplex", f"{t} {head}"):
        return "Townhouse"
    if re.search(r"penthouse", t):
        return "Penthouse"
    if re.search(r"\b(condo|condominiums?|residences?|apartment|unit|gardens)\b", t):
        return "Condo"
    if lot and has_beds:
        return "House"  # a plot of its own and bedrooms: a house ("Modern Home with Private Apartment")
    if re.search(r"\b(villa|villas|house|home)\b", f"{t} {head}"):
        return "House"
    if re.search(r"\b(condominium|condo|apartment)\b", head):
        return "Condo"
    return "House" if lot else "Condo"


class NobaArubaSpider(BaseSpider):
    agency_id = "noba-aruba"
    agency_name = "Noba Real Estate Aruba"
    website = SITE
    logo_url = f"{SITE}/wp-content/uploads/2024/10/Noba-real-estate-aruba.png"
    start_urls = [API]
    min_delay = 4.0

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        try:
            items = json.loads(page.html)
        except ValueError:
            self._miss("listing api")
            return []
        cards = []
        for it in items:
            if "listing-category-buy" not in (it.get("class_list") or []):
                continue  # rentals (listing-category-rent): sales only
            cards.append({
                "source_url": it["link"].rstrip("/") + "/",
                "id": str(it["id"]),
                "title": clean(html.unescape(re.sub(r"<[^>]+>", "", it["title"]["rendered"]))),
                "modified": it.get("modified"),
            })
        return cards

    def next_page_url(self, page: Doc) -> str | None:
        return None  # one page of up to 100

    @staticmethod
    def _lines(page: Doc) -> list[str]:
        for tag in page.node.select("script, style, svg, noscript"):
            tag.decompose()
        return [l.strip() for l in page.node.get_text("\n").split("\n") if l.strip()]

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        raw = page.html
        photo = page.attr('meta[property="og:image"]', "content")
        pin = PIN.search(raw)
        lines = self._lines(page)
        title = card["title"]

        price_i = next((i for i, l in enumerate(lines) if re.match(r"^\$\s*[\d.,]+$", l)), None)
        if price_i is None:
            return {"skip": "no price"}
        price_text = lines[price_i]
        details = lines.index("Details") if "Details" in lines[price_i:] else None
        if details is None:
            return {"skip": "no Details section"}

        # facts between the price and "Details": "2" "bedrooms", "183 m²" "build up size"
        facts: dict[str, str] = {}
        block = lines[price_i + 1 : details]
        for i, label in enumerate(block):
            low = label.lower()
            if low in ("bedrooms", "bathrooms", "half bathrooms", "lot size", "build up size") and i > 0:
                value = block[i - 1]
                if re.match(r"^[\d.,]+(\s*m²)?$", value):
                    facts[low] = value
        # Noba leaves the counts at 0 when they are not filled in: 0 is unknown (0 bedrooms only for a studio)
        beds = int(parse_number(facts["bedrooms"])) if facts.get("bedrooms") else None
        baths = parse_number(facts.get("bathrooms")) or None
        if beds == 0 and not re.search(r"\bstudio\b", f"{title} {' '.join(lines[details:details + 30])}", re.I):
            beds = None
        if baths is not None and facts.get("half bathrooms"):
            baths += 0.5 * (parse_number(facts["half bathrooms"]) or 0)
        lot = parse_number((facts.get("lot size") or "").replace("m²", "")) or None
        built = parse_number((facts.get("build up size") or "").replace("m²", "")) or None

        end = next((i for i in range(details, len(lines)) if lines[i] in ("Are you interested?",)), min(len(lines), details + 60))
        desc = lines[details + 1 : end]
        # Noba writes the status as the first line of the text: "SOLD!!", "!!!!!SOLD!!!!!"
        first = desc[0] if desc else ""
        status = (
            "Sold" if re.fullmatch(r"[!\s]*SOLD[!\s.]*", first, re.I)
            else "Under contract" if re.fullmatch(r"[!\s]*(UNDER CONTRACT|RESERVED|SALE PENDING|UNDER OFFER)[!\s.]*", first, re.I)
            else "For sale"
        )
        if status != "For sale" or re.fullmatch(r"[!\s]*PRE-?CONSTRUCTION[^a-z]*", first):
            desc = desc[1:]
        desc = [d for d in desc if not re.search(r"\[email|^\+?\d[\d\s-]{6,}$|^Contact us today", d)]
        text = "\n".join(desc).strip()

        agent = None
        if "Contact our agent." in lines:
            j = lines.index("Contact our agent.")
            name = lines[j + 1] if j + 1 < len(lines) and not re.search(r"[@\d]", lines[j + 1]) else None
            phone = next((l for l in lines[j + 1 : j + 4] if re.match(r"^\+?\d[\d\s-]{6,}$", l)), None)
            if name:
                agent = {"name": clean(name), "title": None, "phone": clean(phone), "email": None, "photo": None, "profile_url": None}

        kind = kind_of(title, text, bool(beds), lot, built)
        is_land, is_unit = kind == "Land", kind in ("Condo", "Penthouse")
        if is_land:
            lot, built, beds, baths = lot or built, None, None, None
        elif is_unit:
            lot = None
        pool = ""
        if not is_land and re.search(r"\bpool\b", text, re.I):
            pool = "Shared pool" if is_unit or POOL_SHARED.search(text) else "Private pool"
        lat = lng = None
        if pin:
            lat, lng = float(pin.group(1)), float(pin.group(2))
            if not (12.3 < lat < 12.7 and -70.1 < lng < -69.8):
                lat = lng = None
        if lat is None:
            self._miss("pin")
        return {
            "source_url": card["source_url"],
            "source_listing_id": card["id"],
            "raw_title": title,
            "raw_address": title,
            "raw_district": None,  # not on the page: the pin and the text place it
            "raw_price": parse_number(price_text.replace("$", "")),
            "raw_currency": "USD",
            "price_text": price_text,
            "raw_beds": beds,
            "raw_baths": baths,
            "raw_property_type": kind,
            "raw_status": status,
            "raw_built_area": f"{built:.0f} m²" if built else None,
            "raw_lot_area": f"{lot:.0f} m²" if lot else None,
            "raw_tenure": "Property land" if re.search(r"property land|eigendom|full ownership", f"{title} {text}", re.I) else None,
            "raw_description": text or None,
            "raw_agent": agent,
            "raw_photos": [photo] if photo else [],
            "raw_lat": lat,
            "raw_lng": lng,
            "extra": {"facts": facts, "status_line": first if status != "For sale" else None,
                      "features": {"pool": "Yes", "pool type": pool} if pool else {}},
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return False
