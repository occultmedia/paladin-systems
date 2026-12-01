"""
AJ Real Estate Aruba (https://ajrealestatearuba.com) — site-specific code only.

Terms (read 30 November 2026): robots.txt allows everything but /wp-admin/;
the site has no terms, privacy or disclaimer page, only a footer copyright
line ("All rights reserved"). OK to index.

How the site is built (checked 30 November 2026):

  * WordPress with the MyHome theme. The listings are an "estate" post type
    in the public REST API (/wp-json/wp/v2/estate, 39 on 30 Nov 2026); its
    class_list carries the offer type (offer-type-sale, -hot-offer,
    -under-contract, -sold, -rented) and the property type
    (property-type-house-for-sale, -land, -commercial-properties,
    -condominium, -for-rent). The API has no price or facts, so each listing
    page is read.
  * A listing page, as text: the title, the address line, the price as
    "$309.000,00" (USD with a European thousands point) and "AWG550,000.00",
    then label/value pairs ("Property type:", "Offer type:", "District:",
    "Street:", "Bedrooms:", "Bathrooms:", "Property size:" "161 m2",
    "Lot size:" "995 m2"), "Details" and the description up to "ID:", then
    the agents (name, phone, e-mail).
  * The <estate-map :config='...'> element holds the pin (estate.position)
    and the main photo (a 400x250 thumbnail of the full image).
"""

from __future__ import annotations

import html
import json
import re
from typing import Any

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_number

SITE = "https://ajrealestatearuba.com"
API = f"{SITE}/wp-json/wp/v2/estate?per_page=100&_fields=id,link,title,modified,class_list"
MAP = re.compile(r"<estate-map[^>]*:config='([^']*)'", re.S)
LABELS = ("Property type:", "Offer type:", "District:", "Street:", "Bedrooms:", "Bathrooms:", "Property size:", "Lot size:")
TYPES = {"house-for-sale": "House", "land": "Land", "commercial-properties": "Commercial", "condominium": "Condo"}
DISTRICTS = {"san-nicolas": "San Nicolas", "oranjestad": "Oranjestad", "noord": "Noord", "paradera": "Paradera", "santa-cruz": "Santa Cruz", "savaneta": "Savaneta"}


def usd(text: str | None) -> float | None:
    """'$309.000,00' -> 309000; '$1,250,000.00' -> 1250000."""
    if not text:
        return None
    digits = re.sub(r"[^\d.,]", "", text)
    if re.search(r",\d{2}$", digits):      # European: 309.000,00
        digits = digits[:-3].replace(".", "")
    elif re.search(r"\.\d{2}$", digits):   # US: 309,000.00
        digits = digits[:-3].replace(",", "")
    else:
        digits = digits.replace(".", "").replace(",", "")
    return float(digits) if digits else None


class AjArubaSpider(BaseSpider):
    agency_id = "aj-aruba"
    agency_name = "AJ Real Estate Aruba"
    website = SITE
    logo_url = f"{SITE}/wp-content/uploads/2025/02/Logo_site.png"
    start_urls = [API]
    min_delay = 8.0  # its CDN showed a "Checking your browser" page after a 4 s pace (30 Nov 2026)

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        try:
            items = json.loads(page.html)
        except ValueError:
            self._miss("estate api")
            return []
        cards = []
        for it in items:
            classes = it.get("class_list") or []
            offers = sorted(c.removeprefix("offer-type-") for c in classes if c.startswith("offer-type-"))
            kinds = sorted(c.removeprefix("property-type-") for c in classes if c.startswith("property-type-"))
            cards.append({
                "source_url": it["link"].rstrip("/") + "/",
                "id": str(it["id"]),
                "title": clean(html.unescape(re.sub(r"<[^>]+>", "", it["title"]["rendered"]))),
                "offer": " ".join(offers),
                "kind": " ".join(kinds),
                "modified": it.get("modified"),
            })
        return cards

    def next_page_url(self, page: Doc) -> str | None:
        return None  # one page of up to 100

    def is_closed(self, card: dict[str, Any]) -> bool:
        return "sold" in card.get("offer", "").split()

    @staticmethod
    def _lines(page: Doc) -> list[str]:
        for tag in page.node.select("script, style, svg, noscript"):
            tag.decompose()
        return [l.strip() for l in page.node.get_text("\n").split("\n") if l.strip()]

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        offers, kinds = card.get("offer", "").split(), card.get("kind", "").split()
        if "rented" in offers or "for-rent" in kinds:
            return {"skip": "rental"}

        cfg = MAP.search(page.html)
        estate = (json.loads(html.unescape(cfg.group(1))).get("estate") or {}) if cfg else {}
        lines = self._lines(page)
        title = card["title"]

        # facts: "Bedrooms:" "2"
        facts: dict[str, str] = {}
        for i, l in enumerate(lines[:-1]):
            if l in LABELS and l.rstrip(":").lower() not in facts:
                facts[l.rstrip(":").lower()] = lines[i + 1]
        if "offer type" not in facts:
            self._miss("facts")

        kind = next((TYPES[k] for k in kinds if k in TYPES), None)
        if kind is None:
            self._miss("type")
        price_text = next((l for l in lines if re.fullmatch(r"\$\s*[\d.,]+", l)), None)
        if price_text is None and estate.get("price"):
            price_text = estate["price"][0].get("price")
        price = usd(price_text)
        if price is not None and price < 50_000 and kind != "Land":
            # e.g. "$22,000" on a whole development (Caribbean Town): not an asking price. The
            # text is kept aside, since the base class would read a price back out of price_text.
            price, price_shown, price_text = None, price_text, None
        else:
            price_shown = None

        offer = (facts.get("offer type") or "").lower()
        status = (
            "Sold" if "sold" in offers or offer == "sold"
            else "Under contract" if "under-contract" in offers or offer == "under contract"
            else "For sale"
        )

        # a development lists "3 / 4 / 5": the smallest unit is read; a typo like "512" is dropped
        beds = parse_number(facts.get("bedrooms"))
        if beds is not None and beds > 30:
            beds = None
        baths = parse_number(facts.get("bathrooms"))
        built = parse_number((facts.get("property size") or "").replace("m2", ""))
        lot = parse_number((facts.get("lot size") or "").replace("m2", ""))
        if kind == "Land":
            beds = baths = built = None
        elif kind == "Condo":
            lot = None

        # the address line follows the title (the first time it is printed alone)
        address = None
        if title in lines:
            j = lines.index(title)
            nxt = lines[j + 1] if j + 1 < len(lines) else ""
            if nxt and not nxt.startswith("Properties") and "Aruba" in nxt:
                address = nxt
        district = (facts.get("district") or "").strip()
        district = (district.title() if district.islower() else district) or next((DISTRICTS[s] for s in card["source_url"].split("/") if s in DISTRICTS), None)

        desc = []
        if "Details" in lines:
            start = lines.index("Details") + 1
            end = next((i for i in range(start, len(lines)) if lines[i] in ("ID:", "Share on Facebook")), min(len(lines), start + 80))
            desc = [d for d in lines[start:end] if not re.search(r"@|^\+?\d[\d\s-]{6,}$|^www\.", d)]
        text = "\n".join(desc).strip()

        agent = None
        if "Views:" in lines:
            j = lines.index("Views:") + 2
            name = lines[j] if j < len(lines) and not re.search(r"[@\d]", lines[j]) else None
            phone = next((l for l in lines[j + 1 : j + 3] if re.match(r"^\+?\d[\d\s-]{6,}$", l)), None)
            if name:
                agent = {"name": clean(name), "title": None, "phone": clean(phone), "email": None, "photo": None, "profile_url": None}

        pos = estate.get("position") or {}
        lat, lng = pos.get("lat"), pos.get("lng")
        if not (isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and 12.3 < lat < 12.7 and -70.1 < lng < -69.8):
            lat = lng = None
            self._miss("pin")
        photo = re.sub(r"-\d+x\d+(\.\w+)$", r"\1", estate["image"]) if estate.get("image") else None

        pool = "Private pool" if kind not in ("Land", None) and re.search(r"\bpool\b", text, re.I) else ""
        return {
            "source_url": card["source_url"],
            "source_listing_id": card["id"],
            "raw_title": title,
            "raw_address": address or title,
            "raw_district": district,
            "raw_price": price if price and price > 0 else None,
            "raw_currency": "USD",
            "price_text": price_text,
            "raw_beds": int(beds) if beds is not None else None,
            "raw_baths": baths,
            "raw_property_type": kind,
            "raw_status": status,
            "raw_built_area": f"{built:.0f} m²" if built else None,
            "raw_lot_area": f"{lot:.0f} m²" if lot else None,
            "raw_tenure": "Long lease" if re.search(r"long[- ]lease|erfpacht", text, re.I) else "Property land" if re.search(r"property land|eigendom", text, re.I) else None,
            "raw_description": text or None,
            "raw_agent": agent,
            "raw_photos": [photo] if photo else [],
            "raw_lat": lat,
            "raw_lng": lng,
            "extra": {"facts": facts, "offer": card.get("offer"), "price_shown": price_shown, "features": {"pool": "Yes", "pool type": pool} if pool else {}},
        }
