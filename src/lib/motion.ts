/*
 * Baseline's "water drop" motion (1 December 2026): cards and windows land like a
 * drop of water, out of a soft blur, a touch small, a slight overshoot, then
 * still. One spring for everything so the whole app moves alike. Leaving is
 * quicker than arriving, so nothing lingers. People who ask their device for
 * reduced motion get a plain fade (MotionConfig reducedMotion="user").
 */

import type { Transition, Variants } from "framer-motion";

/** The drop: quick, with a small overshoot (damping ratio about 0.75). */
export const DROP: Transition = { type: "spring", stiffness: 420, damping: 27, mass: 0.75 };
/** For larger windows: the same feel, a little heavier. */
export const DROP_SOFT: Transition = { type: "spring", stiffness: 300, damping: 28, mass: 0.9 };
const OUT: Transition = { duration: 0.16, ease: [0.4, 0, 1, 1] };

/** A card popping up (map cards, hover cards, auction cards). */
export const dropIn: Variants = {
  hidden: { opacity: 0, scale: 0.9, y: 10, filter: "blur(8px)" },
  shown: { opacity: 1, scale: 1, y: 0, filter: "blur(0px)", transition: { ...DROP, opacity: { duration: 0.1 }, filter: { duration: 0.2 } } },
  gone: { opacity: 0, scale: 0.96, y: 6, filter: "blur(4px)", transition: OUT },
};

/** A large window (full details) rising over the map. */
export const sheetIn: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 28, filter: "blur(10px)" },
  shown: { opacity: 1, scale: 1, y: 0, filter: "blur(0px)", transition: { ...DROP_SOFT, opacity: { duration: 0.2 }, filter: { duration: 0.28 } } },
  gone: { opacity: 0, scale: 0.98, y: 14, filter: "blur(6px)", transition: OUT },
};

/** A full-screen panel on a phone sliding up (no blur: cheap on phones). */
export const panelIn: Variants = {
  hidden: { opacity: 0, y: 36, scale: 0.98 },
  shown: { opacity: 1, y: 0, scale: 1, transition: { ...DROP_SOFT, opacity: { duration: 0.18 } } },
  gone: { opacity: 0, y: 20, transition: OUT },
};

/** A drawer opening in place (Filters): height springs, the content settles in. */
export const drawer: Variants = {
  hidden: { height: 0, opacity: 0 },
  shown: { height: "auto", opacity: 1, transition: { height: DROP_SOFT, opacity: { duration: 0.2, delay: 0.04 } } },
  gone: { height: 0, opacity: 0, transition: { height: { duration: 0.2, ease: [0.4, 0, 0.2, 1] }, opacity: { duration: 0.12 } } },
};

/** Shorthand for <motion.div {...drop(dropIn)}>. */
export const drop = (v: Variants) => ({ variants: v, initial: "hidden", animate: "shown", exit: "gone" }) as const;
