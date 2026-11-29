"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

/*
 * Brand: the product is "Baseline" (named Terminal until 28 Nov 2026), powered by Sequence Data.
 * Logo: BASELINE with a lime glow sweeping through the letters (BaselineLogo).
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
 * capitals, light grey, over the lit rim of a planet seen from space: a shallow
 * arc from the B to the E, thickest at the top, thinning and fading as it curves
 * away, with a soft atmosphere inside it. A lime glow sweeps through the letters
 * and along the rim from left to right, then rests, on a loop (still when motion
 * is reduced).
 * Before: a line through the middle of the name; before that a house outline.
 *
 * `size` is the type size in px.
 */
export function BaselineLogo({ tone = "black", size = 19, run = true, className = "" }: { tone?: Tone; size?: number; run?: boolean; className?: string }) {
  // light grey name (28 November 2026): quiet, still readable on white (#8E9299) and on dark (#D4D4D8)
  const ink = tone === "black" ? "#8E9299" : "#D4D4D8";
  const tracking = 0.3; // letter spacing; the last letter's is taken back so the name ends with the E
  const type: React.CSSProperties = { fontSize: size, letterSpacing: `${tracking}em`, marginRight: `-${tracking}em`, lineHeight: 1.2 };
  // under the name: the lit rim of a planet seen from space, a shallow arc from the B to the E, thickest at
  // the top and thinning as it curves away, with a soft atmosphere just inside it
  const arcH = Math.max(6, Math.round(size * 0.5));
  const rim = Math.max(1, Math.round(size * 0.075 * 2) / 2);
  // --ring: where the flash's band starts, as a share of the arc's height, so it is as thick as the rim at the top
  const arc: React.CSSProperties = { width: `calc(100% - ${tracking}em)`, height: arcH, top: "1.3em", ["--rim" as string]: `${rim}px`, ["--ring" as string]: `${Math.round(100 - ((rim + 1.5) / arcH) * 100)}%` };
  const rimColor = tone === "black" ? "rgb(82 82 91 / 0.75)" : "rgb(228 228 231 / 0.85)";
  const atmosphere = tone === "black" ? "rgb(113 113 122 / 0.32)" : "rgb(172 250 104 / 0.22)";
  // pause the flash while the logo is off screen (a footer logo needs no animation while you read the top)
  const rootRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !run || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) delete el.dataset.offscreen;
      else el.dataset.offscreen = "";
    });
    io.observe(el);
    return () => io.disconnect();
  }, [run]);
  return (
    // room under the name for the arc, so it never crowds what comes below
    <span ref={rootRef} className={`relative inline-flex items-center leading-none ${className}`} style={{ paddingBottom: Math.round(size * 0.3) }} aria-label="Baseline" role="img">
      <span aria-hidden className="relative font-[family-name:var(--font-wordmark)] font-semibold uppercase" style={{ ...type, color: ink }}>
        Baseline
        <span className="baseline-logo-arc pointer-events-none absolute left-0" style={{ ...arc, borderTopColor: rimColor, boxShadow: `inset 0 ${rim * 2}px ${rim * 4}px -${rim}px ${atmosphere}` }} />
        {run && (
          // the same flash, travelling along the rim with the letters (the glow sits on the unclipped wrapper)
          <span className="baseline-logo-rule-glow pointer-events-none absolute left-0" style={arc}>
            <span className="baseline-logo-arc-shine absolute inset-0" />
          </span>
        )}
      </span>
      {run && (
        // the brand's running light: a lime glow passing through the same letters
        <span aria-hidden className="baseline-logo-shine pointer-events-none absolute left-0 top-0 font-[family-name:var(--font-wordmark)] font-semibold uppercase" style={type}>
          Baseline
        </span>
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
      <BaselineLogo tone={tone} size={20} />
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
