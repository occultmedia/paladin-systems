"""
Century 21 Aruba: listings imported from a page the user saved, not indexed.

century21aruba.com puts its search and listing pages behind an AWS WAF bot
challenge (see the agency-permissions note, 28 November 2026), so Baseline's
spiders do not read it and nothing here contacts the site. Century 21 Aruba
gave the user permission to show its listings; the user saved the listing
cards of a search page themselves (as Markdown) and this reads that file.

    python -m terminal_spider.c21_import imports/<file>.md --dry-run
    python -m terminal_spider.c21_import imports/<file>.md

What a card gives: name, area ("Bakval (Noord)"), type, bedrooms, bathrooms
("5½+"), the view, one size in m², the price in US$, a badge ("New Listing",
"Price Reduced"), the photo and the listing page. No map pin (placed by the
area it names) and no description.

For homes the one size is sometimes the house (260 m² for a 3-bedroom villa)
and sometimes the plot (2,694 m² "and lease land", 1,600 m² for a 2-bedroom
flat); the card does not say which, so it is kept in the text and in extra,
not as built or lot size, and homes get no value signal from it. For vacant
land it is the plot, and is kept as the lot size. "SOLD" before the photo and
an "Under Contract" badge set the status; "Full Ownership" in the name is
eigendom, "Lease Land" erfpacht.

It is a snapshot: nothing refreshes it at night, and a home that sells stays
listed until a newer saved page is imported (then archive the ones that are
no longer on it). Not in SPIDERS, so the nightly run never touches it.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_number

SITE = "https://century21aruba.com"
CARD = re.compile(
    r"\[(?P<sold>SOLD)?!\[(?P<alt>[^\]]*)\]\((?P<photo>https://static\.century21aruba\.com/[^)\s]+)\)\]\((?P<url>https://century21aruba\.com/en/d/[^\s)]+?-(?P<id>\d+))(?:\s+\"[^\"]*\")?\)"
    r"\s*(?P<badge>[A-Za-z][A-Za-z ]{2,30}?)?\s*"
    r"US\$\s*(?P<price>[\d,]+)\s*\[\*\*(?P<title>.+?)\*\*(?P<area>.+?)\*\*(?P<type>.+?)\*\*\s*(?P<facts>[^_\]]*?)_\d+/\d+_\]",
    re.S,
)
TYPES = {"vacant land": "Land", "single family homes": "House", "condos/apartments": "Condo", "condos": "Condo", "apartments": "Condo", "condominiums": "Condo", "townhouses": "Townhouse", "land": "Land", "lots": "Land", "commercial": "Commercial"}


def baths_of(v: str) -> float | None:
    """'8½+' -> 8.5; '10' -> 10."""
    m = re.match(r"(\d+)(½)?", v.strip())
    return (int(m.group(1)) + (0.5 if m.group(2) else 0)) if m else None


def parse_cards(text: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for m in CARD.finditer(text):
        # homes: "10 · 8½+ · Pool View · 1,147 m²"; land: "Inland View · 13,585 m²"; some have no size
        facts = [f.strip() for f in m.group("facts").split("·") if f.strip()]
        counts = [f for f in facts if re.fullmatch(r"\d+(½)?\+?", f)]
        beds = int(counts[0]) if counts else None
        baths = baths_of(counts[1]) if len(counts) > 1 else None
        view = next((f for f in facts if f not in counts and "m²" not in f), None)
        size = next((parse_number(f.replace("m²", "")) for f in facts if "m²" in f), None)
        area = clean(m.group("area"))
        place, district = (re.match(r"^(.*?)\s*\((.*?)\)$", area).groups() if re.match(r"^.*\(.*\)$", area) else (area, None))
        out.setdefault(m.group("id"), {
            "source_url": m.group("url"),
            "id": m.group("id"),
            "title": clean(m.group("title").replace("\\|", "|")),
            "place": clean(place),
            "district": clean(district),
            "type": clean(m.group("type")),
            "beds": beds,
            "baths": baths,
            "view": view,
            "size_m2": size,
            "price": parse_number(m.group("price")),
            "badge": clean(m.group("badge")),
            "sold": bool(m.group("sold")),
            "photo": m.group("photo"),
        })
    return list(out.values())


class Century21ImportSpider(BaseSpider):
    agency_id = "c21-aruba"
    agency_name = "Century 21 Aruba"
    website = SITE
    # The logo the user supplied (29 Nov 2026), served by Baseline itself: public/logos/agencies/
    logo_url = "/logos/agencies/century21-aruba.png"
    min_delay = 0.0
    jitter = 0.0

    def __init__(self, *, path: Path, **kw: Any) -> None:
        super().__init__(**kw)
        self.path = path
        self.start_urls = [f"file:{path}"]

    # nothing here goes to the network: the saved file is the index, the cards are the pages
    async def _load_robots(self) -> None:
        self._robots = None

    async def load(self, url: str) -> Doc | None:
        if url.startswith("file:"):
            return Doc.parse(f"<pre>{self.path.read_text()}</pre>")
        return Doc.parse("<html><body></body></html>")

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        return parse_cards(self.path.read_text())

    def next_page_url(self, page: Doc) -> str | None:
        return None

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        kind = TYPES.get((card["type"] or "").lower(), "House")
        title = card["title"]
        if kind == "House" and re.search(r"town ?house", title, re.I):
            kind = "Townhouse"
        size = card.get("size_m2")
        is_land = kind == "Land"
        lease = bool(re.search(r"lease ?land|erfpacht", title, re.I))
        owned = bool(re.search(r"full ownership|property land|eigendom", title, re.I))
        badge = (card.get("badge") or "").lower()
        status = "Sold" if card.get("sold") or badge == "sold" else "Under contract" if re.search(r"contract|pending|reserved", badge) else "For sale"
        text = "\n".join(x for x in [
            f"{card['type']} in {card['place']}{', ' + card['district'] if card.get('district') else ''}.",
            f"{card['view']}." if card.get("view") else None,
            # land: the one size is the plot; homes: house or plot, not stated
            None if is_land or not size else f"Size given by the agency: {size:,.0f} m² (house or plot not stated).",
            "Full ownership land (eigendom)." if owned else None,
            "Listed with lease land." if lease else None,
        ] if x)
        return {
            "source_url": card["source_url"],
            "source_listing_id": card["id"],
            "raw_title": title,
            "raw_address": f"{title}, {card['place']}" if card.get("place") else title,
            "raw_district": ", ".join(x for x in (card.get("place"), card.get("district")) if x) or None,
            "raw_price": card["price"],
            "raw_currency": "USD",
            "price_text": f"US$ {card['price']:,.0f}" if card.get("price") else None,
            "raw_beds": None if is_land else card.get("beds"),
            "raw_baths": None if is_land else card.get("baths"),
            "raw_property_type": kind,
            "raw_status": status,
            "raw_built_area": None,  # see the module docstring: one size, house or plot not stated
            "raw_lot_area": f"{size:.0f} m²" if is_land and size else None,
            "raw_tenure": "Erfpacht" if lease else "Eigendom" if owned else None,
            "raw_description": text,
            "raw_agent": None,
            "raw_photos": [card["photo"]] if card.get("photo") else [],
            "raw_lat": None,
            "raw_lng": None,
            "extra": {"import": self.path.name, "badge": card.get("badge"), "view": card.get("view"), "size_m2_unstated": None if is_land else size, "type": card.get("type")},
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return False

    def _plan(self, cards, previous):  # every card is re-read from the file (no pages to save)
        return cards


def main() -> int:
    from .__main__ import make_client

    ap = argparse.ArgumentParser(prog="terminal_spider.c21_import")
    ap.add_argument("file", type=Path)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    cards = parse_cards(args.file.read_text())
    print(f"{len(cards)} listings in {args.file.name}")
    if args.dry_run:
        for c in cards:
            print(f"  {c['id']}  {c['title']:<32} {c['place']:<14} {c['district'] or '-':<9} ${c['price']:>12,.0f}  {c['beds']} bd {c['baths']} ba  {c['size_m2']} m²  {c['badge'] or ''}")
        return 0
    db = make_client()
    spider = Century21ImportSpider(path=args.file, db=db)
    stats = asyncio.run(spider.run())
    print(f"new {stats.rows_new}, changed {stats.rows_changed}, unchanged {stats.rows_unchanged}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
