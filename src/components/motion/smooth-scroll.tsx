"use client";

/**
 * Site-wide smooth scrolling (Lenis). Off for people who ask for reduced
 * motion. Inner scroll areas (dropdown feeds, map canvases) opt out with
 * data-lenis-prevent; horizontal table scrolling is left to the browser.
 */

import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

export function SmoothScroll() {
  useEffect(() => {
    // off for reduced motion, and on touch screens: they scroll smoothly by themselves,
    // and Lenis' frame loop would keep the phone busy (and warm) the whole time
    if (window.matchMedia("(prefers-reduced-motion: reduce), (hover: none) and (pointer: coarse)").matches) return;
    const lenis = new Lenis({
      lerp: 0.11,
      wheelMultiplier: 1,
      smoothWheel: true,
      anchors: { offset: -72 },
      autoRaf: true,
      prevent: (node) => node.closest?.(".mapboxgl-map, .leaflet-container, [data-lenis-prevent]") !== null,
    });
    return () => lenis.destroy();
  }, []);
  return null;
}
