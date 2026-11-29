"use client";

/*
 * The full AI market report (29 November 2026): the latest nightly sweep of
 * every listing (lib/market-report.ts), opened from the AI Signal briefing.
 * A full-page overlay in the dashboard's dark glass: the headline and summary,
 * the market in numbers, the report's sections, districts compared, property
 * types, listings worth a look (open on the map), cautions, and next steps.
 */

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Building2, Home, LandPlot, Sparkles, TriangleAlert, X } from "lucide-react";
import { useEffect } from "react";
import { GrainField } from "@/components/landing/grain-field";
import { useMarketReport, type ListingBrief, type MarketReport, type Stance } from "@/lib/market-report";

const usd = (n: number | null | undefined) =>
  n == null ? "–" : n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n)}`;
const m2 = (n: number | null | undefined) => (n == null ? "–" : `$${n.toLocaleString("en-US")}/m²`);
const STANCE: Record<Stance, string> = {
  value: "bg-lime/15 text-lime ring-lime/30",
  premium: "bg-white/10 text-white ring-white/20",
  balanced: "bg-white/[0.06] text-zinc-300 ring-white/10",
  "thin data": "bg-transparent text-zinc-500 ring-white/10",
};
const KIND_ICON: Record<string, typeof Home> = { House: Home, Condo: Building2, Land: LandPlot };
const card = "rounded-2xl border border-white/[0.1] bg-white/[0.04] p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] backdrop-blur-xl";

export function MarketReportView({ onClose, onOpenListing }: { onClose: () => void; onOpenListing: (id: string) => void }) {
  const { report, loading, error } = useMarketReport(true);
  const reduce = useReducedMotion();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Market report"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduce ? 0.1 : 0.4, ease: [0.4, 0, 0.2, 1] }}
      className="fixed inset-0 z-[2000] overflow-y-auto overscroll-contain bg-[#0B0C0A] font-sans text-white antialiased"
      data-lenis-prevent
    >
      <GrainField variant="band" particles={false} className="fixed -z-10 opacity-70" />
      <div className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#0B0C0A]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-5 py-3">
          <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
            <Sparkles size={13} className="text-lime" /> AI Signal · Market report
          </p>
          <button type="button" onClick={onClose} aria-label="Close the market report" className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[1100px] px-5 pb-20 pt-8">
        {loading && <p className="py-24 text-center text-[13px] text-zinc-500">Loading the latest report…</p>}
        {!loading && (error || !report) && (
          <p className="py-24 text-center text-[13px] text-zinc-400">
            {error ? "The report could not load right now." : "The first market report is written after tonight's Index run."}
          </p>
        )}
        {report && <MarketReportContent r={report} onOpenListing={(id) => { onOpenListing(id); onClose(); }} />}
      </div>
    </motion.div>
  );
}

export function MarketReportContent({ r, onOpenListing }: { r: MarketReport; onOpenListing: (id: string) => void }) {
  const f = r.facts;
  const t = r.report;
  const stance = new Map(t.districts.map((d) => [d.district, d]));
  const known = new Map<string, ListingBrief>(
    [...f.value_signals.below_market, ...f.value_signals.above_market, ...f.same_home_different_prices.largest_gaps, ...f.last_7_days.really_new_examples].map((b) => [b.listing_id, b]),
  );
  const when = new Date(r.created_at).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Aruba" });

  return (
    <article>
      <header>
        <p className="text-[12px] text-zinc-500">
          {when} AST · {f.coverage.agencies_indexed} agencies · {r.source === "claude" ? "written by Claude from the Index" : "computed from the Index"}
        </p>
        <h1 className="mt-3 max-w-[30ch] font-display text-[30px] font-bold leading-[1.1] tracking-tight sm:text-[40px]">{t.headline}</h1>
        <p className="mt-4 max-w-[70ch] text-[15px] leading-relaxed text-zinc-300">{t.summary}</p>
      </header>

      {/* the market in numbers */}
      <section aria-label="The market in numbers" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["For sale", f.market.for_sale.toLocaleString("en-US")],
          ["Median asking", usd(f.market.median_asking_usd)],
          ["Median per m²", m2(f.market.median_per_m2_usd)],
          ["Under contract", String(f.market.under_contract)],
          ["Below market", String(f.value_signals.below_market_count)],
          ["Above market", String(f.value_signals.above_market_count)],
        ].map(([k, v]) => (
          <div key={k} className={`${card} !p-4`}>
            <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-zinc-500">{k}</p>
            <p className="mt-1.5 font-display text-[22px] font-bold tabular-nums">{v}</p>
          </div>
        ))}
      </section>

      {/* the analysis */}
      <section aria-label="Analysis" className="mt-8 grid gap-3 md:grid-cols-2">
        {t.sections.map((s) => (
          <div key={s.title} className={card}>
            <h2 className="font-display text-[16px] font-semibold tracking-tight">{s.title}</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-zinc-300">{s.text}</p>
          </div>
        ))}
      </section>

      {/* districts compared */}
      <section aria-label="Districts compared" className={`${card} mt-8 overflow-hidden !p-0`}>
        <h2 className="px-5 pt-5 font-display text-[16px] font-semibold tracking-tight">Districts compared</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="text-[10.5px] uppercase tracking-[0.12em] text-zinc-500">
              <tr className="border-b border-white/[0.08]">
                <th className="px-5 py-2.5 font-medium">District</th>
                <th className="px-3 py-2.5 text-right font-medium">For sale</th>
                <th className="px-3 py-2.5 text-right font-medium">Median asking</th>
                <th className="px-3 py-2.5 text-right font-medium">Per m²</th>
                <th className="px-3 py-2.5 text-right font-medium">Below / above</th>
                <th className="px-5 py-2.5 font-medium">AI take</th>
              </tr>
            </thead>
            <tbody>
              {f.by_district.filter((d) => d.district !== "Aruba" && d.district !== "Unknown").map((d) => {
                const s = stance.get(d.district);
                return (
                  <tr key={d.district} className="border-b border-white/[0.05] align-top last:border-0">
                    <td className="px-5 py-3 font-medium">{d.district}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-zinc-300">{d.for_sale}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-zinc-300">{usd(d.median_asking_usd)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-zinc-300">{m2(d.median_per_m2_usd)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-zinc-300">{d.below_market} / {d.above_market}</td>
                    <td className="px-5 py-3 text-zinc-400">
                      {s && <span className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize ring-1 ${STANCE[s.stance]}`}>{s.stance}</span>}
                      {s?.take}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* property types */}
      <section aria-label="Property types" className="mt-8 grid gap-3 sm:grid-cols-3">
        {Object.entries(f.by_kind).filter(([k]) => ["House", "Condo", "Land"].includes(k)).map(([k, s]) => {
          const Icon = KIND_ICON[k] ?? Home;
          return (
            <div key={k} className={card}>
              <p className="flex items-center gap-2 font-display text-[15px] font-semibold"><Icon size={15} className="text-lime" /> {k === "Condo" ? "Condos" : k === "House" ? "Houses" : "Land"}</p>
              <p className="mt-3 font-display text-[24px] font-bold tabular-nums">{usd(s.median_asking_usd)}</p>
              <p className="text-[12px] text-zinc-500">median asking · {s.for_sale} for sale</p>
              <p className="mt-2 text-[12.5px] text-zinc-300">Middle half {usd(s.p25_asking_usd)} to {usd(s.p75_asking_usd)} · {m2(s.median_per_m2_usd)}{k === "Land" ? " of plot" : ""}</p>
            </div>
          );
        })}
      </section>

      {/* worth a look */}
      {t.opportunities.length > 0 && (
        <section aria-label="Worth a look" className="mt-8">
          <h2 className="font-display text-[18px] font-semibold tracking-tight">Worth a look</h2>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {t.opportunities.map((o) => {
              const b = known.get(o.listing_id);
              return (
                <li key={o.listing_id}>
                  <button type="button" onClick={() => onOpenListing(o.listing_id)} className={`${card} flex w-full items-center gap-4 !p-4 text-left transition-colors hover:bg-white/[0.08]`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{b?.name ?? o.listing_id}</span>
                      <span className="block text-[12px] text-zinc-500">{[b?.district, b?.kind, b?.bedrooms ? `${b.bedrooms} bd` : null].filter(Boolean).join(" · ")}</span>
                      <span className="mt-1.5 block text-[12.5px] leading-snug text-zinc-300">{o.reason}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-[15px] font-bold tabular-nums">{usd(b?.asking_usd)}</span>
                      <span className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-lime">On the map <ArrowRight size={12} /></span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* next steps and cautions */}
      <section aria-label="Next steps" className="mt-8 grid gap-3 md:grid-cols-3">
        {[
          ["For agents", t.for_agents],
          ["For investors", t.for_investors],
          ["Watch out", t.watch_outs],
        ].map(([title, items]) => (
          <div key={title as string} className={card}>
            <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold">
              {title === "Watch out" && <TriangleAlert size={14} className="text-zinc-400" />}
              {title as string}
            </h2>
            <ul className="mt-3 space-y-2">
              {(items as string[]).map((x, i) => (
                <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-zinc-300">
                  <span className="mt-[8px] size-1 shrink-0 rounded-full bg-lime" />
                  {x}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <p className="mt-10 max-w-[90ch] text-[11.5px] leading-relaxed text-zinc-500">
        {f.history_note} {f.coverage.note} Asking prices, not sale prices. Not investment advice: check every listing with its agency.
      </p>
    </article>
  );
}
