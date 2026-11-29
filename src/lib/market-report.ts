"use client";

/*
 * The nightly AI market report (scraper/terminal_spider/market_report.py): the
 * latest row of market_reports, members only (RLS: is_member()).
 */

import { useEffect, useState } from "react";
import { supabase, useUser } from "./auth";
import { useAccess } from "./plan";

export type Stance = "value" | "premium" | "balanced" | "thin data";

export interface MarketReportText {
  headline: string;
  summary: string;
  sections: { title: string; text: string }[];
  districts: { district: string; stance: Stance; take: string }[];
  opportunities: { listing_id: string; reason: string }[];
  watch_outs: string[];
  for_agents: string[];
  for_investors: string[];
}

interface Segment {
  for_sale: number;
  median_asking_usd: number | null;
  p25_asking_usd: number | null;
  p75_asking_usd: number | null;
  median_per_m2_usd: number | null;
  below_market: number;
  above_market: number;
}

export interface ListingBrief {
  listing_id: string;
  name: string | null;
  district: string | null;
  kind: string;
  bedrooms: number | null;
  asking_usd: number | null;
  per_m2_usd: number | null;
  vs_comparables_pct: number | null;
  comparables: number;
}

export interface MarketFacts {
  as_of: string;
  index_started: string;
  history_note: string;
  coverage: { agencies_indexed: number; note: string };
  market: Segment & { under_contract: number; marked_sold_on_agency_sites: number };
  by_kind: Record<string, Segment>;
  by_district: (Segment & { district: string; under_contract: number })[];
  value_signals: { judged: number; below_market_count: number; above_market_count: number; below_market: ListingBrief[]; above_market: ListingBrief[] };
  same_home_different_prices: { homes_listed_by_several_agencies: number; with_price_gap_2pct_or_more: number; largest_gaps: (ListingBrief & { spread_pct: number; lowest_usd: number; highest_usd: number })[] };
  last_7_days: { really_new_examples: ListingBrief[] };
}

export interface MarketReport {
  id: number;
  created_at: string;
  as_of: string;
  source: "claude" | "computed";
  model: string | null;
  facts: MarketFacts;
  report: MarketReportText;
}

/** The latest market report, loaded when `enabled` (members only). */
export function useMarketReport(enabled: boolean) {
  const { user } = useUser();
  const member = useAccess() === "member";
  const key = enabled && user && member ? user.id : null;
  const [state, setState] = useState<{ key: string; data: MarketReport | null; error: string | null } | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (!key || !sb) return;
    let live = true;
    sb.from("market_reports" as never)
      .select("id,created_at,as_of,source,model,facts,report")
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (!live) return;
        const row = ((data ?? []) as unknown as MarketReport[])[0] ?? null;
        setState({ key, data: row, error: error?.message ?? null });
      });
    return () => {
      live = false;
    };
  }, [key]);
  const current = state && state.key === key ? state : null;
  return { report: current?.data ?? null, loading: Boolean(key) && !current, error: current?.error ?? null };
}
