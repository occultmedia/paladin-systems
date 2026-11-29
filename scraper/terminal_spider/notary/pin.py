"""
Pin a notary auction by hand (29 November 2026).

Mapbox has no street-level data for Aruba, so an auction's address can only be
placed approximately (its neighbourhood, or the district centre). With only a
few auctions a month, the team places them exactly instead: right-click the
house in Google Maps, click the coordinates at the top of the menu (that copies
them), and run:

    python -m terminal_spider.notary.pin list
    python -m terminal_spider.notary.pin set "Bloemond 14" "12.5195, -70.0407"
    python -m terminal_spider.notary.pin set 3 12.5195,-70.0407      # by its number in the list
    python -m terminal_spider.notary.pin clear "Bloemond 14"          # back to the automatic pin

A hand-placed pin (pin_source 'manual') shows as exact in the app, and the
nightly run keeps it while the auction's address stays the same.
"""

from __future__ import annotations

import argparse
import re
import sys
from typing import Any

LAT, LNG = (12.38, 12.68), (-70.10, -69.83)  # Aruba, a little generous
EXACT = {"manual": "exact (by hand)", "mapbox": "exact", "listing": "exact (listing)", "area": "neighbourhood", "district": "district centre", None: "no pin"}


def parse_coords(text: str) -> tuple[float, float]:
    """'12.5195, -70.0407' or '12.5195,-70.0407' or '12.5195 -70.0407' -> (12.5195, -70.0407), inside Aruba."""
    nums = re.findall(r"-?\d{1,3}\.\d+", text)
    if len(nums) != 2:
        raise ValueError(f"expected two numbers like '12.5195, -70.0407', got {text!r}")
    lat, lng = float(nums[0]), float(nums[1])
    if not (LAT[0] <= lat <= LAT[1] and LNG[0] <= lng <= LNG[1]):
        raise ValueError(f"{lat}, {lng} is not in Aruba (check the order: latitude first, about 12.5; then longitude, about -70.0)")
    return lat, lng


def _rows(db: Any) -> list[dict[str, Any]]:
    return (
        db.table("notary_auctions")
        .select("id,auction_key,address,district,status,auction_date,pin_source,lat,lng,title")
        .order("auction_date", desc=False)
        .execute()
        .data
        or []
    )


def _pick(rows: list[dict[str, Any]], which: str) -> dict[str, Any]:
    if which.isdigit() and 1 <= int(which) <= len(rows):
        return rows[int(which) - 1]
    hits = [r for r in rows if which.lower() in (r.get("address") or "").lower() or which.lower() in (r.get("title") or "").lower()]
    if len(hits) == 1:
        return hits[0]
    raise SystemExit(f"{len(hits)} auctions match {which!r}; use its number from `list`." if hits else f"No auction matches {which!r}; see `list`.")


def cmd_list(db: Any) -> int:
    rows = _rows(db)
    for i, r in enumerate(rows, 1):
        when = (r.get("auction_date") or "")[:10] or "no date"
        print(f"{i:>2}. {when}  {r['status']:<22} {(r.get('address') or '-'):<30} {r.get('district') or '-':<11} pin: {EXACT.get(r.get('pin_source'), r.get('pin_source'))}")
    if not rows:
        print("No auctions.")
    return 0


def cmd_set(db: Any, which: str, coords: str) -> int:
    lat, lng = parse_coords(coords)
    r = _pick(_rows(db), which)
    db.table("notary_auctions").update(
        {"lat": lat, "lng": lng, "pin_source": "manual", "geocoded_address": r.get("address")}
    ).eq("id", r["id"]).execute()
    print(f"Pinned {r.get('address')} at {lat}, {lng} (exact).")
    return 0


def cmd_clear(db: Any, which: str) -> int:
    from .pipeline import Geocoder

    r = _pick(_rows(db), which)
    lat, lng, src = Geocoder(db).pin(r.get("address") or "", r.get("district"), r["auction_key"])
    db.table("notary_auctions").update(
        {"lat": lat, "lng": lng, "pin_source": src, "geocoded_address": r.get("address") if src else None}
    ).eq("id", r["id"]).execute()
    print(f"{r.get('address')}: back to the automatic pin ({EXACT.get(src, src)}).")
    return 0


def main() -> int:
    from ..__main__ import make_client

    ap = argparse.ArgumentParser(prog="terminal_spider.notary.pin", description="Pin a notary auction by hand.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="every auction, its address and how it is pinned")
    s = sub.add_parser("set", help="pin an auction at coordinates copied from Google Maps")
    s.add_argument("auction", help="part of its address, or its number from `list`")
    s.add_argument("coords", help='e.g. "12.5195, -70.0407"')
    c = sub.add_parser("clear", help="drop the hand-placed pin and go back to the automatic one")
    c.add_argument("auction")
    args = ap.parse_args()
    if args.cmd == "set":
        parse_coords(args.coords)  # check before connecting
    db = make_client()
    if args.cmd == "list":
        return cmd_list(db)
    if args.cmd == "set":
        return cmd_set(db, args.auction, args.coords)
    return cmd_clear(db, args.auction)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ValueError as e:
        sys.exit(f"Not saved: {e}")
