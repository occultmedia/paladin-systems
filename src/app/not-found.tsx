import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MapPin } from "lucide-react";
import { BaselineLogo } from "@/components/logo";
import { GrainField } from "@/components/landing/grain-field";

export const metadata: Metadata = { title: "Page not found | Baseline", robots: { index: false } };

/* The 404 page (29 November 2026), in the welcome screen's design: the brand's
   grainy lime-to-black gradient and one frosted glass card. */
export default function NotFound() {
  return (
    <main className="relative isolate grid min-h-[100svh] place-items-center overflow-hidden bg-[#0B0C0A] px-5 py-16 font-sans text-white antialiased">
      <GrainField variant="rise" particles="desktop" className="-z-10 opacity-80" />
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(0_0_0/0.35))]" />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -z-10 size-[40vmax] -translate-x-[70%] -translate-y-[75%] rounded-full bg-lime/[0.14] blur-[90px]" />

      <div className="relative w-full max-w-[500px] overflow-hidden rounded-[28px] border border-white/[0.12] bg-white/[0.05] px-8 pb-10 pt-10 text-center shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_0_0_1px_rgb(255_255_255/0.03),0_40px_120px_-40px_rgb(0_0_0/0.9)] backdrop-blur-2xl backdrop-saturate-150 sm:px-12">
        <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.45),transparent)]" />

        <Link href="/" aria-label="Baseline home" className="inline-flex">
          <BaselineLogo tone="white" size={15} />
        </Link>

        <p className="mt-10 font-display text-[88px] font-bold leading-none tracking-tight text-white [text-shadow:0_0_40px_rgb(172_250_104/0.35)] sm:text-[112px]">404</p>
        <p className="mt-5 inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.32em] text-white/60">
          <MapPin size={13} strokeWidth={1.75} className="text-lime" /> Page not found
        </p>
        <h1 className="mt-3 font-display text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[30px]">This page isn&apos;t on the map.</h1>
        <p className="mx-auto mt-3 max-w-[34ch] text-[14.5px] leading-relaxed text-white/65">
          It may have moved, or the link is out of date. The market is still where you left it.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 rounded-full bg-lime px-5 py-3 font-display text-[14px] font-semibold text-zinc-950 shadow-[0_8px_30px_-10px_rgb(172_250_104/0.8)] transition-colors hover:bg-white"
          >
            <ArrowLeft size={15} strokeWidth={2} className="transition-transform group-hover:-translate-x-0.5" />
            Back to the homepage
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-5 py-3 font-display text-[14px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/[0.12]"
          >
            Log in
          </Link>
        </div>
      </div>
    </main>
  );
}
