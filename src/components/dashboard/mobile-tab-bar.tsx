"use client";

/*
 * The dashboard's tabs on phones (30 November 2026): an app-style bar fixed to the
 * bottom of the screen, in reach of the thumb, instead of six tabs squeezed into
 * one row under the logo. Dark frosted glass like the top of the dashboard; the
 * lit tab gets a soft lime pill that glides between tabs. Tapping the tab you are
 * on scrolls back to the top, as in native apps. Hidden from lg up (the desktop
 * header keeps its pill switch).
 */

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

export type MobileTab<T extends string> = {
  id: T;
  label: string;
  icon: LucideIcon;
  /** a small count on the icon (Watchlist) */
  count?: number;
  /** drawn filled when lit (the Watchlist pin) */
  fillWhenOn?: boolean;
};

export function MobileTabBar<T extends string>({ tabs, tab, onTab }: { tabs: MobileTab<T>[]; tab: T; onTab: (t: T) => void }) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#0B0C0A]/[0.88] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 lg:hidden"
    >
      {/* a faint lit edge along the top of the glass */}
      <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(172_250_104/0.35),transparent)]" />
      <div role="tablist" className="mx-auto flex h-16 max-w-xl items-stretch px-1.5">
        {tabs.map(({ id, label, icon: Icon, count, fillWhenOn }) => {
          const on = id === tab;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={count ? `${label}, ${count}` : label}
              onClick={() => (on ? window.scrollTo({ top: 0, behavior: "smooth" }) : onTab(id))}
              className="group relative flex min-w-0 flex-1 touch-manipulation select-none flex-col items-center justify-center gap-1 [-webkit-tap-highlight-color:transparent]"
            >
              <span className="relative flex h-7 w-12 items-center justify-center transition-transform duration-150 ease-out group-active:scale-90">
                {on && (
                  <motion.span
                    layoutId="mobile-tab-pill"
                    className="absolute inset-0 rounded-full bg-lime/[0.16] ring-1 ring-lime/25"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon
                  size={19}
                  strokeWidth={on ? 2 : 1.6}
                  fill={fillWhenOn && on ? "currentColor" : "none"}
                  className={`relative transition-colors duration-200 ${on ? "text-lime" : "text-zinc-400"}`}
                />
                {!!count && (
                  <span className="absolute -top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-lime px-1 font-mono text-[9px] font-semibold leading-none text-zinc-950 ring-2 ring-[#0B0C0A]">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </span>
              <span className={`max-w-full truncate px-0.5 text-[10.5px] font-medium leading-none tracking-tight transition-colors duration-200 ${on ? "text-white" : "text-zinc-500"}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
