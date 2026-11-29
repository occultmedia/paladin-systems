"""
The nightly AI market report (29 November 2026): a full sweep of Aruba's
for-sale market as Baseline indexes it, written by Claude from computed facts.

    python -m terminal_spider.market_report              # facts + report, saved to market_reports
    python -m terminal_spider.market_report --dry-run    # print the facts and the report, save nothing
    python -m terminal_spider.market_report --facts-only # print the facts only (no API call)

1. facts(): every active listing in property_master, summarised: the market by
   type, district and price band; price per m² (homes on built size, land on
   plot size); the value signals (Below / Above market against comparable
   homes); homes several agencies list at different prices; land by title
   (eigendom / erfpacht); building projects; and what changed: status changes
   and price changes from listing_events, and listings that are genuinely new
   (first seen after their agency's first indexing day).
2. Claude (claude-opus-5-5, high effort) writes the report from those facts as
   JSON (the schema below), using only numbers in the facts. Without
   ANTHROPIC_API_KEY, a computed report from the same facts is saved instead.
3. Saved in market_reports; the dashboard shows the latest one to members.

The Index started on 23 November 2026, so early reports are a snapshot of the
market as it stands, not a trend: the facts say so, and the prompt tells the
model not to call homes "new" that are only new to Baseline.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import statistics
import sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any

log = logging.getLogger("terminal_spider.market_report")

MODEL = "claude-opus-5-5"
SQFT_PER_M2 = 10.7639
HOME_TYPES = {"House", "Villa", "Townhouse", "Condo", "Apartment", "Penthouse", "Studio"}
BANDS = [(0, 300_000, "under $300k"), (300_000, 500_000, "$300k-$500k"), (500_000, 1_000_000, "$500k-$1M"),
         (1_000_000, 2_000_000, "$1M-$2M"), (2_000_000, 10**12, "$2M and up")]


def _med(xs: list[float]) -> float | None:
    xs = [x for x in xs if x]
    return round(statistics.median(xs)) if xs else None


def _q(xs: list[float], q: float) -> float | None:
    xs = sorted(x for x in xs if x)
    if not xs:
        return None
    return round(xs[min(len(xs) - 1, int(q * (len(xs) - 1) + 0.5))])


def _m2_price(r: dict[str, Any]) -> float | None:
    """Price per m²: homes on built size, land on plot size."""
    p = r.get("asking_price_usd")
    if not p:
        return None
    if r.get("asset_class") == "Land" or r.get("property_type") == "Land":
        size = r.get("lot_sqft")
    else:
        size = r.get("built_sqft")
    return round(float(p) / (float(size) / SQFT_PER_M2)) if size else None


def _kind(r: dict[str, Any]) -> str:
    t = r.get("property_type") or r.get("asset_class") or "Other"
    if r.get("asset_class") == "Land":
        return "Land"
    if t in ("Condo", "Apartment", "Penthouse", "Studio"):
        return "Condo"
    if t in ("House", "Villa"):
        return "House"
    return t


def _brief(r: dict[str, Any]) -> dict[str, Any]:
    return {
        "listing_id": r["listing_id"],
        "name": r.get("asset_name"),
        "district": r.get("district"),
        "kind": _kind(r),
        "bedrooms": r.get("bedrooms"),
        "asking_usd": round(float(r["asking_price_usd"])) if r.get("asking_price_usd") else None,
        "per_m2_usd": _m2_price(r),
        "vs_comparables_pct": round(float(r["price_vs_comps_pct"]), 1) if r.get("price_vs_comps_pct") is not None else None,
        "comparables": r.get("comps_count") or 0,
        "vs_district_pct": round(float(r["price_vs_district_pct"]), 1) if r.get("price_vs_district_pct") is not None else None,
        "tenure": r.get("tenure"),
        "agencies": len(r.get("offers") or []) or 1,
    }


def facts(db: Any) -> dict[str, Any]:
    from .normalise import _all

    cols = ("listing_id,asset_class,property_type,asset_name,bedrooms,bathrooms,built_sqft,lot_sqft,tenure,district,"
            "asking_price_usd,first_price_usd,price_change_pct,signal,comps_count,price_vs_comps_pct,price_vs_district_pct,"
            "agency_id,listing_status,status_changed_at,first_seen,days_on_market,confidence_score,project_id,offers,pool")
    rows = _all(lambda: db.table("property_master").select(cols).eq("status", "active").order("id"))
    today = datetime.now(timezone.utc).date()
    week_ago = (today - timedelta(days=7)).isoformat()
    events = _all(lambda: db.table("listing_events").select("property_id,event,observed_on,price_usd,change_pct,old_status,new_status")
                  .gte("observed_on", week_ago).neq("event", "Listed").order("id"))
    agencies = {a["id"]: a["name"] for a in (db.table("agencies").select("id,name").execute().data or [])}
    projects = {p["id"]: p["name"] for p in (db.table("projects").select("id,name").execute().data or [])}

    # a placeholder price (under $10k) is not a price: such listings are left out of every figure
    for_sale = [r for r in rows if r.get("listing_status") == "For sale" and float(r.get("asking_price_usd") or 0) >= 10_000]
    first_seen = [r["first_seen"][:10] for r in rows if r.get("first_seen")]
    index_started = min(first_seen) if first_seen else today.isoformat()
    agency_first = defaultdict(lambda: "9999")
    for r in rows:
        if r.get("first_seen"):
            agency_first[r["agency_id"]] = min(agency_first[r["agency_id"]], r["first_seen"][:10])
    # genuinely new: first seen after the day its agency was first indexed
    really_new = [r for r in for_sale if r.get("first_seen") and r["first_seen"][:10] > agency_first[r["agency_id"]] and r["first_seen"][:10] >= week_ago]

    def segment(rs: list[dict[str, Any]]) -> dict[str, Any]:
        prices = [float(r["asking_price_usd"]) for r in rs]
        m2 = [_m2_price(r) for r in rs]
        sig = Counter(r.get("signal") for r in rs)
        return {
            "for_sale": len(rs),
            "median_asking_usd": _med(prices),
            "p25_asking_usd": _q(prices, 0.25),
            "p75_asking_usd": _q(prices, 0.75),
            "median_per_m2_usd": _med(m2),
            "listings_with_size": sum(1 for x in m2 if x),
            "below_market": sig.get("UNDERVALUED", 0),
            "above_market": sig.get("OVERPRICED", 0),
        }

    by_kind: dict[str, list] = defaultdict(list)
    for r in for_sale:
        by_kind[_kind(r)].append(r)

    by_district: dict[str, list] = defaultdict(list)
    for r in for_sale:
        by_district[r.get("district") or "Unknown"].append(r)
    status_by_district = Counter((r.get("district") or "Unknown", r.get("listing_status")) for r in rows)
    districts = []
    no_district = sum(len(rs) for d, rs in by_district.items() if d in ("Aruba", "Unknown", ""))
    for d, rs in sorted(by_district.items(), key=lambda kv: -len(kv[1])):
        if len(rs) < 4 or d in ("Aruba", "Unknown", ""):
            continue  # too few to compare, or no district known (counted in market.district_not_known)
        kinds = defaultdict(list)
        for r in rs:
            kinds[_kind(r)].append(r)
        districts.append({
            "district": d,
            **segment(rs),
            "under_contract": status_by_district.get((d, "Under contract"), 0),
            "marked_sold": status_by_district.get((d, "Sold"), 0),
            "by_kind": {k: {"for_sale": len(v), "median_asking_usd": _med([float(x["asking_price_usd"]) for x in v]),
                            "median_per_m2_usd": _med([_m2_price(x) for x in v])} for k, v in kinds.items() if len(v) >= 2},
        })

    bands = []
    for lo, hi, label in BANDS:
        rs = [r for r in for_sale if lo <= float(r["asking_price_usd"]) < hi]
        bands.append({"band": label, "for_sale": len(rs), "kinds": dict(Counter(_kind(r) for r in rs))})

    # value signals: only listings with enough comparable homes to judge
    judged = [r for r in for_sale if (r.get("comps_count") or 0) >= 3 and r.get("price_vs_comps_pct") is not None]
    below = sorted((r for r in judged if r.get("signal") == "UNDERVALUED"), key=lambda r: float(r["price_vs_comps_pct"]))[:14]
    above = sorted((r for r in judged if r.get("signal") == "OVERPRICED"), key=lambda r: -float(r["price_vs_comps_pct"]))[:8]

    # the same home, different asking prices at different agencies
    gaps = []
    for r in for_sale:
        offers = [o for o in (r.get("offers") or []) if o.get("price_usd")]
        if len(offers) < 2:
            continue
        lo, hi = min(o["price_usd"] for o in offers), max(o["price_usd"] for o in offers)
        if lo and (hi - lo) / lo >= 0.02:
            gaps.append({**_brief(r), "lowest_usd": lo, "highest_usd": hi, "spread_pct": round((hi - lo) / lo * 100, 1),
                         "prices_by_agency": {o.get("agency"): o["price_usd"] for o in offers}})
    gaps.sort(key=lambda g: -g["spread_pct"])
    multi = sum(1 for r in for_sale if len(r.get("offers") or []) > 1)

    land = by_kind.get("Land", [])
    land_title = {}
    for title in ("Eigendom", "Erfpacht"):
        rs = [r for r in land if r.get("tenure") == title]
        land_title[title] = {"for_sale": len(rs), "median_per_m2_usd": _med([_m2_price(r) for r in rs]), "median_asking_usd": _med([float(r["asking_price_usd"]) for r in rs])}
    land_title["not stated"] = {"for_sale": sum(1 for r in land if r.get("tenure") not in ("Eigendom", "Erfpacht"))}
    land_districts = []
    for d in {r.get("district") for r in land}:
        rs = [r for r in land if r.get("district") == d]
        if len(rs) >= 3:
            land_districts.append({"district": d, "for_sale": len(rs), "median_per_m2_usd": _med([_m2_price(r) for r in rs]), "median_asking_usd": _med([float(r["asking_price_usd"]) for r in rs])})
    land_districts.sort(key=lambda x: -x["for_sale"])

    proj = defaultdict(list)
    for r in for_sale:
        if r.get("project_id"):
            proj[r["project_id"]].append(r)
    top_projects = sorted(proj.items(), key=lambda kv: -len(kv[1]))[:10]

    ev = Counter(e["event"] for e in events)
    status_moves = Counter(e.get("new_status") for e in events if e.get("new_status"))
    drops = [e for e in events if e.get("change_pct") is not None and float(e["change_pct"]) < 0]

    agency_share = Counter(agencies.get(r["agency_id"], r["agency_id"]) for r in for_sale)
    return {
        "as_of": today.isoformat(),
        "index_started": index_started,
        "history_note": (
            f"Baseline started indexing on {index_started}; agencies were added one by one up to {max(agency_first.values()) if agency_first else index_started}. "
            "This is a snapshot of the market as it stands, not a trend. Listings are 'new' only when first seen after their agency's first indexing day "
            "(really_new below); every other listing is new to Baseline, not to the market. days on market count from Baseline's first sighting."
        ),
        "coverage": {"agencies_indexed": len(agency_share), "for_sale_by_agency": dict(agency_share.most_common()),
                     "note": "Covers the agencies Baseline indexes, not every listing in Aruba."},
        "market": {"for_sale": len(for_sale), "under_contract": sum(1 for r in rows if r.get("listing_status") == "Under contract"),
                   "marked_sold_on_agency_sites": sum(1 for r in rows if r.get("listing_status") == "Sold"),
                   "sold_note": "Sold = marked sold on the agency's site; the sale date and price are not known. Asking prices only, never sale prices.",
                   "district_not_known": no_district,
                   **segment(for_sale)},
        "by_kind": {k: segment(v) for k, v in sorted(by_kind.items(), key=lambda kv: -len(kv[1]))},
        "by_district": districts,
        "price_bands": bands,
        "value_signals": {
            "method": "Each home's price per m² against at least 3 comparable homes (same type, size and district). Below market = clearly under comparables; Above market = clearly over. Asking prices, not sales.",
            "judged": len(judged), "below_market_count": sum(1 for r in judged if r.get("signal") == "UNDERVALUED"),
            "above_market_count": sum(1 for r in judged if r.get("signal") == "OVERPRICED"),
            "not_judged": len(for_sale) - len(judged),
            "below_market": [_brief(r) for r in below],
            "above_market": [_brief(r) for r in above],
        },
        "same_home_different_prices": {"homes_listed_by_several_agencies": multi, "with_price_gap_2pct_or_more": len(gaps), "largest_gaps": gaps[:10]},
        "land": {"for_sale": len(land), "by_title": land_title, "by_district": land_districts[:8]},
        "building_projects": [{"project": projects.get(pid, str(pid)), "units_for_sale": len(rs),
                               "from_usd": round(min(float(x["asking_price_usd"]) for x in rs)), "to_usd": round(max(float(x["asking_price_usd"]) for x in rs)),
                               "district": rs[0].get("district")} for pid, rs in top_projects],
        "last_7_days": {
            "really_new": len(really_new), "really_new_examples": [_brief(r) for r in sorted(really_new, key=lambda r: r["first_seen"], reverse=True)[:6]],
            "events": dict(ev), "went_under_contract": status_moves.get("Under contract", 0), "marked_sold": status_moves.get("Sold", 0),
            "delisted": status_moves.get("De-listed", 0), "price_drops": len(drops),
            "median_drop_pct": _med([abs(float(e["change_pct"])) for e in drops]) if drops else None,
        },
    }


# ── the report ────────────────────────────────────────────────────────────

SYSTEM = """You are the market analyst behind Baseline, an Aruba real estate market intelligence platform used by real estate agents, brokers and investors.
You receive FACTS as JSON, computed from every for-sale listing Baseline indexes from Aruba's agency websites. Write a full market report: a thorough run-down that compares districts, property types, price levels and individual properties, the way a senior analyst would brief a brokerage on a Monday morning.

Rules:
- Use only numbers that appear in the facts (you may round them). Never invent sales, rents, yields, dates, trends or names.
- Read history_note first. Before there is history, describe the market as it stands; do not claim prices rose or fell, and never call a listing new unless it is in last_7_days.really_new.
- All prices are asking prices in USD. Sold means marked sold on an agency's site, with no sale date or price. Never present asking prices as sale prices.
- Sizes and prices per m² first. Homes are measured on built size, land on plot size. A null per m² means the size is not stated: say so rather than compare it.
- Wording: say "below market" and "above market", never "undervalued" or "overpriced"; call the daily data collection "the Index", never "scrape". Use "Eigendom" (freehold) and "Erfpacht" (government leasehold) for land title.
- Value calls only from value_signals (listings with at least 3 comparables). Name listings only by the listing_id and name the facts give.
- Coverage is the agencies Baseline indexes, not all of Aruba: say so where it matters.
- Plain English, specific, no hype, no emojis. No legal, tax or investment advice: market observations and next steps for agents and investors.
"""

TASK = """Write today's full market report from the FACTS.
- headline: one line, under 120 characters.
- summary: 3-4 sentences: the state of the market today.
- sections: 4-6 short sections (title + 2-4 sentence text) covering the market's shape and price levels, how the districts compare, homes versus condos versus land, value (below / above market), the same home at different prices at different agencies, and what changed this week if anything did.
- districts: one line per district in the facts' by_district (up to 10): its character in numbers, and a stance: "value", "premium", "balanced" or "thin data".
- opportunities: up to 6 listings from value_signals.below_market or largest_gaps worth a look, each with a one-line reason using its numbers.
- watch_outs: 2-5 cautions (above-market pockets, thin data, coverage limits).
- for_agents: 2-3 concrete next steps for an agent; for_investors: 2-3 for an investor.
"""

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "headline": {"type": "string"},
        "summary": {"type": "string"},
        "sections": {"type": "array", "items": {"type": "object", "properties": {"title": {"type": "string"}, "text": {"type": "string"}}, "required": ["title", "text"], "additionalProperties": False}},
        "districts": {"type": "array", "items": {"type": "object", "properties": {"district": {"type": "string"}, "stance": {"type": "string", "enum": ["value", "premium", "balanced", "thin data"]}, "take": {"type": "string"}}, "required": ["district", "stance", "take"], "additionalProperties": False}},
        "opportunities": {"type": "array", "items": {"type": "object", "properties": {"listing_id": {"type": "string"}, "reason": {"type": "string"}}, "required": ["listing_id", "reason"], "additionalProperties": False}},
        "watch_outs": {"type": "array", "items": {"type": "string"}},
        "for_agents": {"type": "array", "items": {"type": "string"}},
        "for_investors": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["headline", "summary", "sections", "districts", "opportunities", "watch_outs", "for_agents", "for_investors"],
    "additionalProperties": False,
}


def ask_claude(f: dict[str, Any]) -> dict[str, Any] | None:
    """The report from Claude, or None (no key, refusal, cut off, or an API error)."""
    if not os.environ.get("ANTHROPIC_API_KEY"):
        log.info("ANTHROPIC_API_KEY not set: saving a computed report")
        return None
    import anthropic

    client = anthropic.Anthropic()
    try:
        # streamed: a long, considered report; fallbacks: a declined request is re-run on a fallback model
        with client.beta.messages.stream(
            model=MODEL,
            max_tokens=64000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            thinking={"type": "adaptive"},
            output_config={"effort": "high", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=SYSTEM,
            messages=[{"role": "user", "content": f"{TASK}\nFACTS:\n{json.dumps(f, ensure_ascii=False)}"}],
        ) as stream:
            msg = stream.get_final_message()
    except anthropic.RateLimitError as e:
        log.warning("Claude rate limit: %s", e)
        return None
    except anthropic.APIStatusError as e:
        log.warning("Claude API %s: %s", e.status_code, e.message)
        return None
    except anthropic.APIConnectionError as e:
        log.warning("Claude connection failed: %s", e)
        return None
    if msg.stop_reason in ("refusal", "max_tokens"):
        log.warning("Claude stopped with %s; saving a computed report", msg.stop_reason)
        return None
    text = next((b.text for b in msg.content if b.type == "text"), None)
    if not text:
        return None
    report = json.loads(text)
    log.info("Claude report: %s input, %s output tokens", msg.usage.input_tokens, msg.usage.output_tokens)
    return report


def computed_report(f: dict[str, Any]) -> dict[str, Any]:
    """A plain report from the same facts, for when Claude is not available."""
    m, vs, gaps = f["market"], f["value_signals"], f["same_home_different_prices"]
    k = f["by_kind"]
    def usd(x: float | None) -> str:
        return "n/a" if not x else (f"${x / 1e6:.2f}M" if x >= 1e6 else f"${x / 1e3:.0f}k")

    def per_m2(x: float | None) -> str:
        return "n/a" if not x else f"${x:,.0f}/m²"
    top = sorted(f["by_district"], key=lambda d: -(d["median_per_m2_usd"] or 0))
    return {
        "headline": f"{m['for_sale']} homes and plots for sale across {len(f['by_district'])} districts; median asking {usd(m['median_asking_usd'])}",
        "summary": (f"Baseline indexes {m['for_sale']} listings for sale from {f['coverage']['agencies_indexed']} agencies, with {m['under_contract']} under contract. "
                    f"The median asking price is {usd(m['median_asking_usd'])} (middle half {usd(m['p25_asking_usd'])} to {usd(m['p75_asking_usd'])}). "
                    f"{vs['below_market_count']} listings price below comparable homes and {vs['above_market_count']} above."),
        "sections": [
            {"title": "By type", "text": "; ".join(f"{name}: {s['for_sale']} for sale, median {usd(s['median_asking_usd'])}" + (f", {per_m2(s['median_per_m2_usd'])}" if s['median_per_m2_usd'] else "") for name, s in list(k.items())[:5]) + "."},
            {"title": "Highest price per m²", "text": "; ".join(f"{d['district']} {per_m2(d['median_per_m2_usd'])}" for d in top[:4] if d["median_per_m2_usd"]) + "."},
            {"title": "Same home, different prices", "text": f"{gaps['homes_listed_by_several_agencies']} homes are listed by more than one agency; {gaps['with_price_gap_2pct_or_more']} of them at prices 2% or more apart."},
        ],
        "districts": [{"district": d["district"], "stance": "thin data" if d["for_sale"] < 8 else "balanced",
                       "take": f"{d['for_sale']} for sale, median {usd(d['median_asking_usd'])}" + (f", {per_m2(d['median_per_m2_usd'])}" if d["median_per_m2_usd"] else "")} for d in f["by_district"][:10]],
        "opportunities": [{"listing_id": b["listing_id"], "reason": f"{b['vs_comparables_pct']}% against {b['comparables']} comparable homes"} for b in vs["below_market"][:6]],
        "watch_outs": [f["history_note"].split(";")[0] + ".", f["coverage"]["note"]],
        "for_agents": ["Check the below-market listings against the agency before calling buyers."],
        "for_investors": ["Compare each opportunity's price per m² with its district median before making an offer."],
    }


def clean(report: dict[str, Any], f: dict[str, Any]) -> dict[str, Any]:
    """Keep only listing ids the facts contain."""
    known = {b["listing_id"] for b in f["value_signals"]["below_market"] + f["value_signals"]["above_market"] + f["same_home_different_prices"]["largest_gaps"] + f["last_7_days"]["really_new_examples"]}
    report["opportunities"] = [o for o in report.get("opportunities", []) if o.get("listing_id") in known][:6]
    return report


def main() -> int:
    from .__main__ import make_client

    ap = argparse.ArgumentParser(prog="terminal_spider.market_report")
    ap.add_argument("--dry-run", action="store_true", help="print the facts and the report; save nothing")
    ap.add_argument("--facts-only", action="store_true", help="print the facts only; no API call")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    db = make_client()
    f = facts(db)
    if args.facts_only:
        print(json.dumps(f, indent=1, ensure_ascii=False))
        return 0
    ai = ask_claude(f)
    report = clean(ai, f) if ai else computed_report(f)
    source = "claude" if ai else "computed"
    if args.dry_run:
        print(json.dumps({"source": source, "report": report}, indent=1, ensure_ascii=False))
        return 0
    db.table("market_reports").insert({"as_of": f["as_of"], "source": source, "model": MODEL if ai else None, "facts": f, "report": report}).execute()
    log.info("saved the %s market report for %s", source, f["as_of"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
