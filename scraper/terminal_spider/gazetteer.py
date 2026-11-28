"""
Aruba gazetteer: where a neighbourhood or street is, for listings without a
map pin of their own.

Agencies often give no pin but name the place: "Sabana Basora Z/N",
"San Miguel 56 B", "Halifat 6", "Belgiestraat 21". Without this the
normaliser only knows the 14 district centres and puts everything else in
the middle of the island (by Hooiberg). With it, the listing sits in the
neighbourhood or on the street it names.

The places are learned from Baseline's own listings: every listing whose
agency printed a real map pin and whose address names a place adds that pin
to the place. A place is kept when at least two pinned listings agree on it
(within 1.5 km of each other), and it sits at their median; a street or area
that one pinned listing gives as its own address is kept on that one pin. Nothing is
looked up outside Baseline. The result is kept in places_aw.json next to
this file and rebuilt by:

    python -m terminal_spider.gazetteer            # rebuild places_aw.json from the pinned listings
    python -m terminal_spider.gazetteer --dry-run  # print what it would keep
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import statistics
import sys
import unicodedata
from pathlib import Path
from typing import Any

log = logging.getLogger("terminal_spider.gazetteer")

CACHE = Path(__file__).with_name("places_aw.json")
MIN_PINS = 2
MAX_SPREAD_M = 1500
# Words that describe a building or listing, not a place.
NOISE = re.compile(
    r"\b(z/?n|unit|units|apt|apartment|condo|condominiums?|floor|level|lot|nr|no|house|home|villa|for sale|sale|"
    r"aruba|the|bedroom|bedrooms|bd|br|ba|m2|m²|sqm|plot|property|land|residences?|residence|at|of|and|with|for)\b",
    re.I,
)
# Phrases that describe the listing, never a place.
NOT_A_PLACE = re.compile(
    r"\b(pool|second|first|third|studio|town|charming|family|newest|newst|development|large|private|community|luxury|"
    r"living|modern|single|model|building|construction|under|next|main road|silent|listing|spacious|potential|"
    r"opportunity|prime|investment|downtown|beautiful|stunning|new|turn key|penthouse|ocean|view|beach front|commercial|"
    r"stylish|full ownership|caya|weg|boulevard|blvd|street|straat)\b$|^(caya|weg|boulevard|blvd)\b|"
    r"\b(townhouse|town house|duplex|available|last|life|views?|city|pre|bedroom|bath|garden home|cottage|exceptional|great|"
    r"location|left|one|type|owned|sqft|reduced|quick|resort|amenities|unique|summer|side|sophisticated|style|retreat|"
    r"story|apartments?|complex|offices?|branded|boutique|restaurant|authentic|brand|built|constructed|newly|lux|"
    r"additional|properties|latest|corner|prefab|incl|permit|allotment|plan|lots|dwelling|condos|park|exclusive|oasis|"
    r"furnished|ground|loft|rooftop|oceanview|renovated|warehouse|business|center|mall|plaza|estate|villas)\b",
    re.I,
)

_places: dict[str, dict[str, Any]] | None = None


def key_of(text: str) -> str:
    """'San Miguel 56 B' -> 'san miguel'; 'Saliña Cerca 55' -> 'salina cerca'; 'Hooiberg 50-A' -> 'hooiberg'."""
    t = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    t = re.sub(r"\(.*?\)", " ", t)
    t = re.sub(r"#?\b\d+[a-z]?(?:[-/ ]?[a-z])?\b|\b[a-z]?-?\d+[a-z]?\b", " ", t)  # house and unit numbers
    t = NOISE.sub(" ", t)
    t = re.sub(r"[^a-z ]+", " ", t)
    t = " ".join(w for w in t.split() if len(w) > 1)  # stray letters ("Z/N" -> "z")
    t = re.sub(r"\bkoochi\b", "kochi", t)  # one place, two spellings
    return re.sub(r"\s+", " ", t).strip()


def candidates(*texts: str | None) -> list[str]:
    """The place names a listing's district, address and title could mean, most specific first."""
    out: list[str] = []
    for text in texts:
        for part in re.split(r"[,|/–—]| - |\(|\s+in\s+", text or "", flags=re.I):
            k = key_of(part)
            if k and 3 <= len(k) <= 40 and len(k.split()) <= 4 and not NOT_A_PLACE.search(k) and k not in out:
                out.append(k)
    return out


def places() -> dict[str, dict[str, Any]]:
    global _places
    if _places is None:
        try:
            _places = json.loads(CACHE.read_text())
        except FileNotFoundError:
            _places = {}
    return _places


def find(*texts: str | None) -> dict[str, Any] | None:
    """The most specific known place a listing names, or None."""
    known = places()
    for k in candidates(*texts):
        if k in known:
            return {"key": k, **known[k]}
    # a known place inside a longer phrase ("4 Bedroom Pool House Turn Key in Tibushi")
    blob = " " + " ".join(key_of(t or "") for t in texts) + " "
    best = None
    for k, p in known.items():
        if p.get("pins", 2) >= 2 and len(k) >= 5 and f" {k} " in blob and (best is None or len(k) > len(best[0])):
            best = (k, p)
    return {"key": best[0], **best[1]} if best else None


def build(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Places from pinned listings: a key named by >= MIN_PINS pinned listings that sit close together."""
    from .normalise import DISTRICT_ALIASES, DISTRICT_CENTERS, distance_m, district_of, printed_pin

    pins: dict[str, list[tuple[float, float]]] = {}
    named: set[str] = set()  # places a pinned listing gives as its address or area (not only in its title)
    for r in rows:
        if r.get("raw_status") == "Skipped" or not printed_pin(r.get("raw_lat"), r.get("raw_lng")):
            continue
        lat, lng = float(r["raw_lat"]), float(r["raw_lng"])
        strong = candidates(r.get("raw_district"), r.get("raw_address"))
        named.update(strong)
        for k in [*strong, *candidates(r.get("raw_title"))]:
            pins.setdefault(k, []).append((lat, lng))
    out: dict[str, dict[str, Any]] = {}
    for k, pts in pins.items():
        pts = list(dict.fromkeys(pts))  # the same pin twice (one listing at two agencies) counts once
        if len(pts) == 1 and k in named:
            # one pinned listing whose address names the place ("Cuquisastraat 22-A"): a street or a small area
            lat1, lng1 = pts[0]
            district = DISTRICT_ALIASES.get(k) or district_of(None, lat1, lng1)
            out[k] = {"lat": round(lat1, 6), "lng": round(lng1, 6), "district": district, "pins": 1}
            continue
        if len(pts) < MIN_PINS:
            continue
        mlat = statistics.median(p[0] for p in pts)
        mlng = statistics.median(p[1] for p in pts)
        near = [p for p in pts if distance_m(mlat, mlng, *p) <= MAX_SPREAD_M]
        if len(near) < MIN_PINS or len(near) < 0.7 * len(pts):
            continue  # the pins disagree: not one place (or a word many places share)
        mlat = statistics.median(p[0] for p in near)
        mlng = statistics.median(p[1] for p in near)
        district = DISTRICT_ALIASES.get(k) or next((n for n in DISTRICT_CENTERS if n.lower() == k), None) \
            or district_of(None, mlat, mlng)
        out[k] = {"lat": round(mlat, 6), "lng": round(mlng, 6), "district": district, "pins": len(near)}
    return dict(sorted(out.items()))


def main() -> int:
    from .__main__ import make_client
    from .normalise import _all

    ap = argparse.ArgumentParser(prog="terminal_spider.gazetteer")
    ap.add_argument("--dry-run", action="store_true", help="print the places, write nothing")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    db = make_client()
    rows = _all(lambda: db.table("raw_listings").select("raw_district,raw_address,raw_title,raw_lat,raw_lng,raw_status").order("id"))
    found = build(rows)
    for k, p in found.items():
        log.info("%-28s %-12s %s pins", k, p["district"], p["pins"])
    log.info("%s places from %s listings", len(found), len(rows))
    if not args.dry_run:
        CACHE.write_text(json.dumps(found, indent=1, ensure_ascii=False) + "\n")
        log.info("saved %s", CACHE.name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
