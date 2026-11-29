"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";

/*
 * Brand: the product is "Baseline" (named Terminal until 28 Nov 2026), powered by Sequence Data.
 * Logo: BASELINE with a line through the middle and a light running along it (BaselineLogo).
 *  - sd-lockup-*.png   : "SD | Sequence Data" lockup (from public/brand/sequence-data-logo-2026.webp)
 *  - sd-monogram-*.png : the SD monogram alone
 *  - sd-icon.png       : white SD on black square (favicon / app icon)
 *  - sd-head-*.png / sd-logo-*.png : older head silhouette marks (still used on 404 / error)
 * Brand: white, clinical surfaces; black and lime #ACFA68 (bg-lime / text-lime) are the only accents.
 */

type Tone = "black" | "white";

/** Old head silhouette. Size it with a height class, e.g. "h-7 w-auto". */
export function SequenceMark({ className = "h-7 w-auto", tone = "black" }: { className?: string; tone?: Tone }) {
  return <Image src={`/brand/sd-head-${tone}.png`} alt="" width={192} height={256} className={className} priority />;
}

/** Old full logo with the wordmark inside the head. Size with a height class. */
export function SequenceLogo({ className = "h-40 w-auto", tone = "black" }: { className?: string; tone?: Tone }) {
  return <Image src={`/brand/sd-logo-${tone}.png`} alt="Sequence Data, Aruba Real Estate Intel" width={677} height={900} className={className} />;
}

/** "SD | Sequence Data" lockup. Size with a height class. */
export function SequenceLockup({ className = "h-5 w-auto", tone = "black" }: { className?: string; tone?: Tone }) {
  return <Image src={`/brand/sd-lockup-${tone}.png`} alt="Sequence Data" width={1000} height={224} className={className} />;
}

/** The SD monogram on its own. */
export function SequenceMonogram({ className = "h-6 w-auto", tone = "black" }: { className?: string; tone?: Tone }) {
  return <Image src={`/brand/sd-monogram-${tone}.png`} alt="" width={777} height={387} className={className} priority />;
}

/**
 * The Baseline logo (29 November 2026): BASELINE in letter-spaced Inter Tight
 * capitals with one line running straight through the middle of the letters,
 * a little past both ends; a lime light runs along it, then rests, on a loop.
 * All in one light-grey ink. (Until 29 Nov the line rose into a house outline
 * and ran under the name.)
 *
 * `size` is the type size in px; the line and its overhang scale with it.
 */
export function BaselineLogo({ tone = "black", size = 19, run = true, className = "" }: { tone?: Tone; size?: number; run?: boolean; className?: string }) {
  // light grey line and name (28 November 2026): quiet, still readable on white (#8E9299) and on dark (#D4D4D8)
  const ink = tone === "black" ? "#8E9299" : "#D4D4D8";
  const tracking = 0.3; // letter spacing; the last letter's is taken back so the name ends with the E
  const stroke = Math.max(1, Math.round((size / 14) * 2) / 2);
  const over = Math.round(size * 0.55); // how far the line runs past the first and last letter
  const box = Math.round(size * 1.2); // the line box the name sits in
  const mid = Math.round(box * 0.5 * 10) / 10; // through the middle of the capitals

  // The line spans the whole name: measure it (a first guess before the font is laid out).
  const textRef = useRef<HTMLSpanElement>(null);
  const [textW, setTextW] = useState(() => Math.round(size * 8 * 0.95));
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const measure = () => setTextW(Math.round(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [size]);
  const total = over + textW + over;
  const d = `M0 ${mid} H${total}`;

  return (
    <span className={`relative inline-flex items-center leading-none ${className}`} style={{ height: box, paddingLeft: over, paddingRight: over }} aria-label="Baseline" role="img">
      {/* the line, behind the letters: it shows between them and past both ends */}
      <svg width={total} height={box} viewBox={`0 0 ${total} ${box}`} fill="none" aria-hidden className="absolute left-0 top-0 overflow-visible">
        <path d={d} stroke={ink} strokeWidth={stroke} strokeLinecap="round" pathLength={1000} />
      </svg>
      <span
        ref={textRef}
        aria-hidden
        className="relative font-[family-name:var(--font-wordmark)] font-semibold uppercase"
        style={{ fontSize: size, letterSpacing: `${tracking}em`, marginRight: `-${tracking}em`, color: ink, lineHeight: `${box}px` }}
      >
        Baseline
      </span>
      {run && (
        // the brand's running light, over the letters: a glowing lime comet along the line (still when motion is reduced)
        <svg width={total} height={box} viewBox={`0 0 ${total} ${box}`} fill="none" aria-hidden className="pointer-events-none absolute left-0 top-0 overflow-visible">
          <g className="baseline-logo-run" strokeLinecap="round" fill="none">
            <path d={d} pathLength={1000} stroke="#ACFA68" strokeWidth={stroke * 5} className="blur l140" />
            <path d={d} pathLength={1000} stroke="rgb(150 232 84 / 0.55)" strokeWidth={stroke * 1.2} className="l220" />
            <path d={d} pathLength={1000} stroke="#ACFA68" strokeWidth={stroke * 1.4} className="l110" />
            <path d={d} pathLength={1000} stroke="#F4FFE8" strokeWidth={stroke * 1.6} className="l22" />
          </g>
        </svg>
      )}
    </span>
  );
}

/**
 * The header wordmark, plus an optional "Powered by Sequence Data" line.
 */
export function Wordmark({ tone = "black", tagline = false }: { tone?: Tone; tagline?: boolean }) {
  const muted = tone === "black" ? "text-zinc-500" : "text-zinc-400";
  return (
    <span className="inline-block leading-none">
      <BaselineLogo tone={tone} size={14} />
      {tagline && (
        <span className={`mt-2 flex items-center gap-1.5 whitespace-nowrap text-[8.5px] font-medium uppercase tracking-[0.14em] ${muted}`}>
          Powered by
          <SequenceMonogram tone={tone} className="h-[9px] w-auto" />
          <span className={tone === "black" ? "text-zinc-800" : "text-zinc-200"}>Sequence Data</span>
        </span>
      )}
    </span>
  );
}
