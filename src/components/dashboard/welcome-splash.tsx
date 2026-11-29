"use client";

/*
 * The welcome screen after logging in (29 November 2026): the brand's grainy
 * lime-to-black gradient with soft, slowly drifting glows, and one frosted glass card with the
 * Baseline logo, "Welcome back", the member's own first name and a fine lime
 * progress line while the dashboard loads behind it.
 *
 * Shown on every login: the login form (and the set-password page) leave a
 * note in this browser tab (markWelcome); AccessGate plays the screen when it
 * finds the note and removes it, so a refresh goes straight to the dashboard.
 * It holds for 3 seconds, then fades into the dashboard, which loads behind it.
 * A click, a key or Escape skips it; with reduced motion it is a short fade.
 *
 * Signing out plays the same screen in reverse ("See you soon", the name)
 * before the account signs out and the homepage opens: every sign-out button
 * calls signOutWithGoodbye(), and GoodbyeHost (in AccessGate) plays it.
 */

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { BaselineLogo } from "@/components/logo";
import { GrainField } from "@/components/landing/grain-field";
import { displayName, logOut, useUser } from "@/lib/auth";
import { useProfile } from "@/lib/profile";

const KEY = "baseline.welcome";
const DURATION = 3000; // ms the welcome holds before it fades into the dashboard
const CALM = [0.4, 0, 0.2, 1] as const; // slow in, slow out: the fades in and out of the screen
const STEPS = ["Signing you in", "Preparing today's market", "Loading your watchlist", "Ready"];
const BYE_DURATION = 2400; // ms the goodbye holds before signing out
const BYE_STEPS = ["Saving your session", "Signing you out", "Signed out"];

// read once per page load (React may run the check twice in development)
let taken: boolean | null = null;

/** Call on a successful login: the next dashboard load in this tab plays the welcome. */
export function markWelcome() {
  taken = null; // a new login in the same page load (log out, log in) plays it again
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    /* storage blocked: no welcome, the dashboard still opens */
  }
}

/** True once per login (the note is removed as it is read). */
export function takeWelcome(): boolean {
  if (taken !== null) return taken;
  try {
    taken = window.sessionStorage.getItem(KEY) === "1";
    window.sessionStorage.removeItem(KEY);
  } catch {
    taken = false;
  }
  return taken;
}

/** The welcome has played: later visits to the dashboard in this page load skip it. */
export function doneWelcome() {
  taken = false;
}

/** The member's first name: their profile, else the name on the account, else the e-mail. */
function useFirstName() {
  const { user } = useUser();
  const { profile } = useProfile();
  const full = profile?.name?.trim() || (user ? displayName(user) : "");
  return full.split(/\s+/)[0] || "there";
}

export function WelcomeSplash({ onDone }: { onDone: () => void }) {
  // the login page has already faded to dark (LoginCurtain): appear on that dark, dissolve into the dashboard
  return <LaserSplash eyebrow="Welcome back" steps={STEPS} duration={DURATION} enter="on-dark" leave="dissolve" onDone={onDone} />;
}

/** The sign-out screen: the same glass card, "See you soon" and the name. */
export function GoodbyeSplash({ onDone }: { onDone: () => void }) {
  // fade in over the dashboard; at the end the words fade and the dark stays, until the homepage fades up from it
  return <LaserSplash eyebrow="See you soon" steps={BYE_STEPS} duration={BYE_DURATION} reverse enter="fade" leave="stay-dark" onDone={onDone} />;
}

function LaserSplash({
  eyebrow,
  steps: STEPS,
  duration,
  reverse = false,
  enter,
  leave,
  onDone,
}: {
  eyebrow: string;
  steps: string[];
  duration: number;
  reverse?: boolean;
  /** "on-dark": the page behind is already dark, show at once; "fade": fade in over the page */
  enter: "on-dark" | "fade";
  /** "dissolve": the whole screen fades into the page; "stay-dark": only the words fade, the dark stays */
  leave: "dissolve" | "stay-dark";
  onDone: () => void;
}) {
  const reduce = useReducedMotion();
  const name = useFirstName();
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const total = reduce ? 1500 : duration;

  useEffect(() => {
    const ticks = STEPS.map((_, i) => window.setTimeout(() => setStep(i), (total * 0.8 * i) / (STEPS.length - 1)));
    const out = window.setTimeout(() => setLeaving(true), total);
    const skip = () => setLeaving(true);
    window.addEventListener("keydown", skip);
    return () => {
      ticks.forEach(window.clearTimeout);
      window.clearTimeout(out);
      window.removeEventListener("keydown", skip);
    };
  }, [total, STEPS]);

  return (
    <AnimatePresence onExitComplete={onDone}>
      {!leaving && (
        <motion.div
          key="welcome"
          role="status"
          aria-live="polite"
          aria-label={`${eyebrow}, ${name}`}
          onClick={() => setLeaving(true)}
          initial={{ opacity: enter === "fade" ? 0 : 1 }}
          animate={{ opacity: 1, transition: { duration: reduce ? 0.3 : 0.9, ease: CALM } }}
          exit={leave === "dissolve" ? { opacity: 0, transition: { duration: reduce ? 0.4 : 1.3, ease: CALM } } : { opacity: 1, transition: { duration: 0.9 } }}
          className="fixed inset-0 z-[3000] grid cursor-pointer place-items-center overflow-hidden bg-[#0B0C0A] font-sans text-white antialiased"
        >
          {/* deep black with a few large, soft glows that drift slowly: lime and graphite, like the site's sections */}
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            {/* the brand's grainy lime-to-black gradient: rising from below to welcome, from the corner like a setting light to say goodbye */}
            <GrainField variant={reverse ? "corner" : "rise"} particles="desktop" className={reverse ? "" : "opacity-80"} />
            {[
              { c: "bg-lime/[0.22]", s: "size-[46vmax]", at: "left-[-12vmax] top-[-14vmax]", x: [0, 40, 0], y: [0, 30, 0], d: 14 },
              { c: "bg-[#2a3a1c]/70", s: "size-[52vmax]", at: "right-[-18vmax] bottom-[-20vmax]", x: [0, -36, 0], y: [0, -24, 0], d: 16 },
              { c: "bg-lime/[0.10]", s: "size-[30vmax]", at: "right-[8vmax] top-[6vmax]", x: [0, -20, 0], y: [0, 26, 0], d: 18 },
              { c: "bg-zinc-500/[0.12]", s: "size-[34vmax]", at: "left-[10vmax] bottom-[-8vmax]", x: [0, 24, 0], y: [0, -18, 0], d: 20 },
              // behind the card's top corner, so the glass has light to frost
              { c: "bg-lime/[0.16]", s: "size-[22vmax]", at: "left-[calc(50%-17vmax)] top-[calc(50%-20vmax)]", x: [0, 30, 0], y: [0, 16, 0], d: 12 },
            ].map((b, i) => (
              <motion.span
                key={i}
                className={`absolute rounded-full blur-[90px] ${b.c} ${b.s} ${b.at}`}
                animate={reduce ? undefined : { x: reverse ? b.x.map((v) => -v) : b.x, y: b.y }}
                transition={{ duration: b.d, ease: "easeInOut", repeat: Infinity }}
              />
            ))}
            <div className="hero-grain absolute inset-0 opacity-[0.12] mix-blend-overlay" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(0_0_0/0.35))]" />
          </div>

          {/* one frosted glass card */}
          <motion.div
            className="relative w-[calc(100%-40px)] max-w-[460px] overflow-hidden rounded-[28px] border border-white/[0.12] bg-white/[0.05] px-8 pb-9 pt-10 text-center shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_0_0_1px_rgb(255_255_255/0.03),0_40px_120px_-40px_rgb(0_0_0/0.9)] backdrop-blur-2xl backdrop-saturate-150 sm:px-12"
            initial={{ opacity: 0, y: reduce ? 0 : 14, scale: reduce ? 1 : 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 1.1, ease: CALM, delay: 0.1 }}
            exit={{ opacity: 0, y: reduce ? 0 : -8, transition: { duration: 0.8, ease: CALM } }}
          >
            {/* a soft light along the top edge of the glass */}
            <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.45),transparent)]" />

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, ease: CALM, delay: 0.35 }}>
              <BaselineLogo tone="white" size={15} />
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, ease: CALM, delay: 0.55 }}
              className="mt-9 text-[11.5px] font-medium uppercase tracking-[0.32em] text-white/60"
            >
              {eyebrow}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: reduce ? 0 : 8, filter: reduce ? "none" : "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 1.2, ease: CALM, delay: 0.7 }}
              className="mt-3 break-words font-display text-[46px] font-bold leading-[1.05] tracking-tight text-white sm:text-[60px]"
            >
              {name}
            </motion.h1>

            {/* progress: a fine lime hairline */}
            <div className="relative mx-auto mt-10 h-px w-full max-w-[220px] overflow-hidden rounded-full bg-white/20">
              <motion.span
                className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,rgb(244_255_232/0.4),#F4FFE8)] shadow-[0_0_8px_rgb(244_255_232/0.7)]"
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: total / 1000, ease: [0.3, 0, 0.2, 1] }}
              />
            </div>
            <div className="mt-4 h-4 text-[12px] text-white/65">
              <AnimatePresence mode="wait">
                <motion.span
                  key={step}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4, ease: CALM }}
                  className={step === STEPS.length - 1 ? "text-white/90" : ""}
                >
                  {STEPS[step]}
                  {step < STEPS.length - 1 ? "…" : ""}
                </motion.span>
              </AnimatePresence>
            </div>
          </motion.div>

          <p className="absolute bottom-6 text-[11px] text-white/45">Click anywhere to continue</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── signing out ──────────────────────────────────────────────────────── */

const SIGN_OUT = "baseline:sign-out";

/** The next page load starts dark and fades up (the script in app/layout.tsx, .arrive-dark in globals.css). */
function markArrival() {
  try {
    window.sessionStorage.setItem("baseline.arrive", "1");
  } catch {
    /* storage blocked: the homepage just appears */
  }
}

/** Sign out with the goodbye screen (inside the dashboard; elsewhere it signs out at once). */
export function signOutWithGoodbye() {
  if (!window.dispatchEvent(new CustomEvent(SIGN_OUT, { cancelable: true }))) return; // a host is playing it
  // a full page load on purpose: nothing of the signed-in session stays in memory
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  void logOut().then(() => window.location.assign("/"));
}

/** Plays the goodbye when a sign-out button is pressed, then signs out and opens the homepage. */
export function GoodbyeHost() {
  const [on, setOn] = useState(false);
  const [out, setOut] = useState(false);
  useEffect(() => {
    const start = (e: Event) => {
      e.preventDefault(); // tells signOutWithGoodbye this host takes it from here
      setOn(true);
    };
    window.addEventListener(SIGN_OUT, start);
    return () => window.removeEventListener(SIGN_OUT, start);
  }, []);
  if (!on) return null;
  if (out) return <div aria-hidden className="fixed inset-0 z-[3000] bg-[#0B0C0A]" />; // dark until the homepage loads
  return (
    <GoodbyeSplash
      onDone={() => {
        setOut(true);
        markArrival();
        // signed out only now, so the screen could still show the member's name;
        // a full page load on purpose: nothing of the signed-in session stays in memory
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        void logOut().then(() => window.location.assign("/"));
      }}
    />
  );
}

/** After logging in: the login page fades to the welcome screen's dark, then the dashboard opens behind it. */
export function LoginCurtain({ onDark }: { onDark: () => void }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      className="fixed inset-0 z-[3000] bg-[#0B0C0A]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduce ? 0.2 : 0.7, ease: CALM }}
      onAnimationComplete={onDark}
    />
  );
}
