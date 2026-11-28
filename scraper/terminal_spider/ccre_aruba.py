"""
C&C Real Estate Aruba (https://www.ccrealestatearuba.com) — site-specific code only.

Terms (read 28 November 2026): robots.txt allows everything (it only blocks
lightbox links and a few named bots). There is no terms or privacy page;
the footer says "© Copyright - 2022 | All Rights Reserved" and nothing about
automated collection. Same position as Coldwell Banker and Bold.

How the site is built (checked 28 November 2026):

  * A Wix site served through Cloudflare; the listing pages are rendered on
    the server, so the HTTP engine reads them.
  * The index is the sitemap: sitemap.xml lists a sitemap per collection.
        dynamic-properties-1_...xml     the For Sale collection (/properties-1/<slug>, 67 pages)
        dynamic-properties-1-1_...xml   an archive of sold homes with no details (skipped)
    The file names carry generated ids, so the spider follows the index
    instead of naming them.
  * A listing page, as text after "< Back": the title, the area (sometimes
    missing), the status (FOR SALE, NEW LISTING, SOLD...), the price, then
    "Property Description" ... "Contact Agent" (name, phone, e-mail) and
    "Property Details": Bedrooms / Bathrooms / Lot Size / Built-up Size,
    each label followed by its value when there is one.
  * Sizes use a dot for thousands on land: "12.241 m²" is 12,241 m².
  * No property type and no map pin: the type is read from the title (land,
    condo or unit, townhouse, commercial, else a house) and the district
    from the area line or the description.
  * Photos are Wix media. The first images of every page are the site's own
    (stock pictures, the logo); prepare() reads one page without listings
    to learn them, and the listing's photo is the first image after those.
"""

from __future__ import annotations

import re
from typing import Any

from .base import BaseSpider
from .doc import Doc
from .parsing import clean, parse_int, parse_number

SITE = "https://www.ccrealestatearuba.com"
SITEMAP = f"{SITE}/sitemap.xml"
FOR_SALE_SITEMAP = re.compile(r"/dynamic-properties-1_[^/]*-sitemap\.xml$")
LISTING = re.compile(r"^https://www\.ccrealestatearuba\.com/properties-1/[^/?#]+$")
MEDIA = re.compile(r"static\.wixstatic\.com/media/([0-9a-f]{6}_[0-9a-f]{32}~mv2\.(?:jpe?g|png|webp))", re.I)
LABELS = ("Bedrooms", "Bathrooms", "Lot Size", "Built-up Size", "Property Type", "Size", "Floors", "Year Built")
UNDER_CONTRACT = re.compile(r"sale in progress|under contract|under offer|pending|reserved|on hold", re.I)
SOLD = re.compile(r"\bsold\b", re.I)
RENT = re.compile(r"for rent|rented|rental", re.I)
STATUS_LINE = re.compile(r"^(for sale|new listing|price reduced|reduced|sold|sale in progress|under contract|under offer|pending|reserved|on hold|for rent|rented|hot deal|exclusive)\b", re.I)
PRICE = re.compile(r"^(?:US)?\$\s?[\d.,]+|^(?:USD|Afl\.?|AWG)\s?[\d.,]+", re.I)
POOL_SHARED = re.compile(r"\b(?:shared|communal|community|common)\s+(?:swimming\s+)?pools?|swimming pool and sundeck|\bpools,", re.I)
POOL_PRIVATE = re.compile(r"\b(?:private|own|plunge|infinity)\s+(?:swimming\s+)?pool\b", re.I)


def kind_of(title: str) -> str:
    t = title.lower()
    if re.search(r"\b(land|lot|plot|terrain|parcel)\b", t):
        return "Land"
    if re.search(r"\b(commercial|office|warehouse|store|shop|restaurant|building for)\b", t):
        return "Commercial"
    if re.search(r"\b(town ?house|duplex)\b", t):
        return "Townhouse"
    if re.search(r"\b(condo|condominium|unit|residences?|apartment|studio|penthouse|suite)\b", t):
        return "Condo"
    return "House"


def m2(value: str | None) -> float | None:
    """'142m²' -> 142, '12.241 m²' -> 12241 (a dot before three digits is a thousands mark)."""
    if not value:
        return None
    n = parse_number(value)
    return n if n and n >= 10 else None


class CcreArubaSpider(BaseSpider):
    agency_id = "ccre-aruba"
    agency_name = "C&C Real Estate Aruba"
    website = SITE
    logo_url = f"{SITE}/favicon.ico"
    start_urls = [SITEMAP]
    min_delay = 4.0

    def __init__(self, *a: Any, **kw: Any) -> None:
        super().__init__(*a, **kw)
        self._child_sitemaps: list[str] = []
        self._site_images: set[str] = set()

    async def prepare(self) -> None:
        # The site's own images (stock pictures, logo) are on every page; learn them from a page with no listing.
        page = await self.load(f"{SITE}/contact-5")
        if page is not None:
            self._site_images = set(MEDIA.findall(page.html))
        logo = re.search(r'"(https://static\.wixstatic\.com/media/[^"]*?~mv2\.png)[^"]*"[^>]*alt="[^"]*logo', page.html, re.I) if page else None
        if logo:
            self.logo_url = logo.group(1)

    # ── index: the sitemap index, then the For Sale collection's sitemap ──

    def parse_index(self, page: Doc) -> list[dict[str, Any]]:
        locs = [l.strip() for l in re.findall(r"<loc>([^<]+)</loc>", page.html)]
        if "<sitemapindex" in page.html[:600]:
            self._child_sitemaps = [l for l in locs if FOR_SALE_SITEMAP.search(l)]
            return []
        return [{"source_url": l} for l in dict.fromkeys(locs) if LISTING.match(l)]

    def next_page_url(self, page: Doc) -> str | None:
        return self._child_sitemaps.pop(0) if self._child_sitemaps else None

    # ── listing page ─────────────────────────────────────────────────────

    @staticmethod
    def _lines(page: Doc) -> list[str]:
        for tag in page.node.select("script, style, svg, noscript"):
            tag.decompose()
        text = page.node.get_text("\n")
        return [l.replace("​", "").strip() for l in text.split("\n") if l.replace("​", "").strip()]

    def parse_detail(self, page: Doc, card: dict[str, Any]) -> dict[str, Any]:
        html = page.html
        lines = self._lines(page)
        if "< Back" not in lines:
            return {"skip": "not a listing page"}
        k = lines.index("< Back")
        title = clean(lines[k + 1]) if len(lines) > k + 1 else None
        head = lines[k + 2 : k + 6]
        area = status = price_text = None
        for l in head:
            if l == "Property Description":
                break
            if price_text is None and PRICE.search(l):
                price_text = l
            elif status is None and STATUS_LINE.search(l):
                status = l
            elif area is None and status is None and price_text is None:
                area = l
        status = (status or "").strip()
        if RENT.search(status):
            return {"skip": f"status {status}"}
        if not price_text or not re.search(r"\d", price_text):
            return {"skip": f"no price ({status or 'none'})"}
        if not title:
            self._miss("title")
            return {"skip": "no title"}

        # description: from "Property Description" to "Contact Agent"
        d0 = lines.index("Property Description") + 1 if "Property Description" in lines else None
        d1 = lines.index("Contact Agent") if "Contact Agent" in lines else None
        body = lines[d0:d1] if d0 is not None and d1 and d1 > d0 else []
        # drop the contact sign-off at the end ("For more information or for viewing. Contact us now! ...")
        for j in range(len(body) - 1, max(-1, len(body) - 9), -1):
            if re.match(r"^for more information", body[j], re.I):
                body = body[:j]
                break
        text = "\n".join(body).strip()

        # details: label, then its value unless the next line is another label
        facts: dict[str, str] = {}
        if "Property Details" in lines:
            i = lines.index("Property Details") + 1
            while i < len(lines) and lines[i] != "QUICK LINKS":
                if lines[i] in LABELS:
                    nxt = lines[i + 1] if i + 1 < len(lines) else ""
                    if nxt and nxt not in LABELS and nxt != "QUICK LINKS":
                        facts[lines[i].lower()] = nxt
                        i += 2
                        continue
                i += 1

        if not area:
            # no area line: a known place in the title ("Property Land in Seroe Pita"), never the title itself
            from .normalise import DISTRICT_ALIASES, DISTRICT_CENTERS

            low = title.lower()
            area = next((p for p in [*DISTRICT_ALIASES, *(n.lower() for n in DISTRICT_CENTERS)] if re.search(rf"\b{re.escape(p)}\b", low)), None)
        kind = kind_of(title)
        is_land, is_unit = kind == "Land", kind in ("Condo",)
        lot, built = m2(facts.get("lot size")), m2(facts.get("built-up size") or facts.get("size"))
        if is_land:
            built = None
        elif is_unit:
            lot = None  # the site repeats the unit size as "Lot Size"
        beds = None if is_land else parse_int(facts.get("bedrooms"))
        if beds is None and not is_land and re.search(r"\bstudio\b", title, re.I):
            beds = 0
        baths = None if is_land else parse_number(facts.get("bathrooms"))

        # agent: the lines after "Contact Agent"
        agent = None
        if d1 is not None:
            block = lines[d1 + 1 : d1 + 5]
            name = block[0] if block and not re.search(r"[@+\d]", block[0]) else None
            phone = next((b for b in block if re.match(r"^\+?[\d\s()-]{7,}$", b)), None)
            mail = next((b for b in block if "@" in b), None)
            if name:
                agent = {"name": clean(name), "title": None, "phone": clean(phone), "email": clean(mail), "photo": None, "profile_url": None}
        if not agent:
            self._miss("agent")

        # photo: the first Wix image that is not one of the site's own
        photo = None
        for mid in MEDIA.findall(html):
            if mid not in self._site_images and not mid.startswith("11062b_"):
                photo = f"https://static.wixstatic.com/media/{mid}"
                break
        if not photo:
            self._miss("photo")

        pool = ""
        if not is_land:
            if POOL_SHARED.search(text) or (is_unit and re.search(r"\bpools?\b", text, re.I)):
                pool = "Shared pool"
            elif POOL_PRIVATE.search(text):
                pool = "Private pool"
        st = "Sold" if SOLD.search(status) else "Under contract" if UNDER_CONTRACT.search(status) else "For sale"
        return {
            "source_url": card["source_url"],
            "source_listing_id": card["source_url"].rsplit("/", 1)[-1],
            "raw_title": title,
            "raw_address": title,
            "raw_district": area,
            "price_text": price_text,
            "raw_currency": "USD" if "$" in price_text or "USD" in price_text.upper() else None,
            "raw_beds": beds,
            "raw_baths": baths,
            "raw_property_type": kind,
            "raw_status": st,
            "raw_built_area": f"{built:.0f} m²" if built else None,
            "raw_lot_area": f"{lot:.0f} m²" if lot else None,
            "raw_tenure": None,  # read from the text by the normaliser
            "raw_description": text or None,
            "raw_agent": agent,
            "raw_photos": [photo] if photo else [],
            "raw_lat": None,
            "raw_lng": None,
            "extra": {"status_label": status or None, "area": area, "facts": facts, "features": {"pool": "Yes", "pool type": pool} if pool else {}},
        }

    def is_closed(self, card: dict[str, Any]) -> bool:
        return False  # the sitemap does not say; sold pages are re-read with the rest
