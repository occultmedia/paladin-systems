"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

/*
 * Brand: the product is "Baseline" (named Terminal until 28 Nov 2026), powered by Sequence Data.
 * Logo: BΛSELINE (the A without its crossbar) with a lime glow sweeping through the letters (BaselineLogo).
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
 * The Baseline logo (29 November 2026): just the name, like a luxury house mark.
 * BΛSELINE in letter-spaced Inter Tight capitals, light grey, with one detail:
 * the A drawn without its crossbar (Λ), clean and architectural. A lime glow
 * sweeps through the letters from left to right, then rests, on a loop (still
 * when motion is reduced, paused while the logo is off screen). The name is read
 * out as "Baseline" (aria-label); the Λ is only drawn.
 *
 * `size` is the type size in px.
 */
export function BaselineLogo({ tone = "black", size = 19, run = true, className = "" }: { tone?: Tone; size?: number; run?: boolean; className?: string }) {
  // light grey name (28 November 2026): quiet, still readable on white (#8E9299) and on dark (#D4D4D8)
  const ink = tone === "black" ? "#8E9299" : "#D4D4D8";
  const tracking = 0.3; // letter spacing; the last letter's is taken back so the name ends with the E
  const type: React.CSSProperties = { fontSize: size, letterSpacing: `${tracking}em`, marginRight: `-${tracking}em`, lineHeight: 1.2 };
  const word = "B\u039BSELINE"; // BΛSELINE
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
    <span ref={rootRef} className={`relative inline-flex items-center leading-none ${className}`} aria-label="Baseline" role="img">
      <span aria-hidden className="relative font-[family-name:var(--font-wordmark)] font-semibold" style={{ ...type, color: ink }}>
        {word}
      </span>
      {run && (
        // the brand's running light: a lime glow passing through the same letters
        <span aria-hidden className="baseline-logo-shine pointer-events-none absolute left-0 top-0 font-[family-name:var(--font-wordmark)] font-semibold" style={type}>
          {word}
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
