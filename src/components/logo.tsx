"use client";

import Image from "next/image";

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
 * capitals, light grey, over a soft shadow on the ground from the B to the E
 * (densest in the middle, fading out to the ends), with a lime glow that sweeps
 * through the letters and along the shadow from left to right, then rests, on a
 * loop (still when motion is reduced).
 * Before: a line through the middle of the name; before that a house outline.
 *
 * `size` is the type size in px.
 */
export function BaselineLogo({ tone = "black", size = 19, run = true, className = "" }: { tone?: Tone; size?: number; run?: boolean; className?: string }) {
  // light grey name (28 November 2026): quiet, still readable on white (#8E9299) and on dark (#D4D4D8)
  const ink = tone === "black" ? "#8E9299" : "#D4D4D8";
  const tracking = 0.3; // letter spacing; the last letter's is taken back so the name ends with the E
  const type: React.CSSProperties = { fontSize: size, letterSpacing: `${tracking}em`, marginRight: `-${tracking}em`, lineHeight: 1.2 };
  // the hairline under the name: from the B to the E, sharp at both tips and a little thicker in the middle
  // a soft shadow on the ground under the name: an oval, densest in the middle, fading out to the ends
  const shadowH = Math.max(4, Math.round(size * 0.32));
  const rule: React.CSSProperties = { width: `calc(100% - ${tracking}em)`, height: shadowH, top: `calc(1.38em - ${shadowH / 2 - 1}px)` };
  // a dark shadow on light backgrounds; on dark ones a dark shadow would vanish, so a faint pale pool instead
  const shade = tone === "black" ? "24 24 27" : "212 212 216";
  const shadow = `radial-gradient(50% 50% at 50% 50%, rgb(${shade} / ${tone === "black" ? 0.42 : 0.3}) 0%, rgb(${shade} / ${tone === "black" ? 0.2 : 0.14}) 45%, rgb(${shade} / 0) 100%)`;
  return (
    // room under the name for the line, so it never crowds what comes below
    <span className={`relative inline-flex items-center leading-none ${className}`} style={{ paddingBottom: Math.round(size * 0.3) }} aria-label="Baseline" role="img">
      <span aria-hidden className="relative font-[family-name:var(--font-wordmark)] font-semibold uppercase" style={{ ...type, color: ink }}>
        Baseline
        <span className="baseline-logo-rule pointer-events-none absolute left-0" style={{ ...rule, background: shadow }} />
        {run && (
          // the same flash, passing along the line with the letters (the glow sits on the unclipped wrapper)
          <span className="baseline-logo-rule-glow pointer-events-none absolute left-0" style={rule}>
            <span className="baseline-logo-rule baseline-logo-rule-shine absolute inset-0" />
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
