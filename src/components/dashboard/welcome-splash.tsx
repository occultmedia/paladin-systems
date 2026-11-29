"use client";

/*
 * The welcome screen after logging in (29 November 2026): dark, lime laser
 * lines sweeping across, the Baseline logo, "Welcome back" and the member's
 * own first name, and a lime progress line while the dashboard loads behind it.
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
const EASE = [0.22, 1, 0.36, 1] as const;
const CALM = [0.4, 0, 0.2, 1] as const; // slow in, slow out: the fades in and out of the screen
const STEPS = ["Signing you in", "Reading today's market", "Loading your watchlist", "Ready"];
const BYE_DURATION = 2400; // ms the goodbye holds before signing out
const BYE_STEPS = ["Saving your session", "Closing the market", "Signing you out", "Signed out"];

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

/** The sign-out screen: the same lasers, running the other way, "See you soon" and the name. */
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
          <GrainField variant="ink" className="-z-10" />

          {/* a faint grid, like the map underneath */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgb(172_250_104)_1px,transparent_1px),linear-gradient(90deg,rgb(172_250_104)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]"
          />

          {!reduce && (
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {/* horizontal lasers crossing at different heights */}
              {[
                { top: "22%", delay: 0.1, dur: 1.6 },
                { top: "38%", delay: 0.55, dur: 1.3 },
                { top: "63%", delay: 0.3, dur: 1.8 },
                { top: "79%", delay: 0.85, dur: 1.4 },
              ].map((l, i) => (
                <motion.span
                  key={i}
                  className="absolute left-0 h-px w-[38vw] bg-[linear-gradient(90deg,transparent,rgb(172_250_104/0.15)_30%,#ACFA68_85%,#F4FFE8)] shadow-[0_0_12px_2px_rgb(172_250_104/0.55)]"
                  style={{ top: l.top }}
                  initial={{ x: reverse ? "140vw" : "-40vw", opacity: 0, scaleX: reverse ? -1 : 1 }}
                  animate={{ x: reverse ? "-40vw" : "140vw", opacity: [0, 1, 1, 0] }}
                  transition={{ duration: l.dur, delay: l.delay, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.9 }}
                />
              ))}
              {/* a scanning beam moving down the screen */}
              <motion.span
                className="absolute inset-x-0 h-[2px] bg-[linear-gradient(90deg,transparent,#ACFA68_20%,#F4FFE8_50%,#ACFA68_80%,transparent)] shadow-[0_0_24px_6px_rgb(172_250_104/0.35)]"
                initial={{ top: reverse ? "105%" : "-5%" }}
                animate={{ top: reverse ? "-5%" : "105%" }}
                transition={{ duration: 2.4, ease: [0.45, 0, 0.25, 1], repeat: Infinity, repeatDelay: 0.4 }}
              />
              {/* corner brackets */}
              {["left-6 top-6 border-l border-t", "right-6 top-6 border-r border-t", "left-6 bottom-6 border-l border-b", "right-6 bottom-6 border-r border-b"].map((c) => (
                <motion.span
                  key={c}
                  className={`absolute size-8 border-[#ACFA68]/60 sm:size-12 ${c}`}
                  initial={{ opacity: 0, scale: 1.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
                />
              ))}
            </div>
          )}

          <motion.div
            className="relative flex w-full max-w-[640px] flex-col items-center px-6 text-center"
            exit={{ opacity: 0, y: -6, filter: "blur(2px)", transition: { duration: 0.8, ease: CALM } }}
          >
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: CALM, delay: 0.2 }}>
              <BaselineLogo tone="white" size={18} />
            </motion.div>

            <motion.p
              initial={{ opacity: 0, letterSpacing: "0.5em" }}
              animate={{ opacity: 1, letterSpacing: "0.28em" }}
              transition={{ duration: 1.1, ease: CALM, delay: 0.4 }}
              className="mt-10 font-mono text-[11px] uppercase text-[#ACFA68] sm:text-[12px]"
            >
              {eyebrow}
            </motion.p>

            <h1 className="mt-4 font-display text-[44px] font-bold leading-none tracking-tight sm:text-[72px]">
              {name.split("").map((ch, i) => (
                <motion.span
                  key={`${ch}-${i}`}
                  className="inline-block [text-shadow:0_0_18px_rgb(172_250_104/0.45)]"
                  initial={{ opacity: 0, y: reduce ? 0 : 10, filter: reduce ? "none" : "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.9, ease: CALM, delay: 0.55 + i * 0.04 }}
                >
                  {ch}
                </motion.span>
              ))}
            </h1>

            {/* progress: a lime laser filling the line while the dashboard loads */}
            <div className="relative mt-12 h-px w-full max-w-[320px] overflow-visible bg-white/10">
              <motion.span
                className="absolute inset-y-0 left-0 bg-[linear-gradient(90deg,rgb(172_250_104/0.2),#ACFA68_70%,#F4FFE8)] shadow-[0_0_10px_1px_rgb(172_250_104/0.7)]"
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: total / 1000, ease: [0.3, 0, 0.2, 1] }}
              />
            </div>
            <div className="mt-4 h-4 font-mono text-[10.5px] uppercase tracking-[0.2em] text-zinc-500">
              <AnimatePresence mode="wait">
                <motion.span
                  key={step}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25 }}
                  className={step === STEPS.length - 1 ? "text-[#ACFA68]" : ""}
                >
                  {STEPS[step]}
                  {step < STEPS.length - 1 ? "…" : ""}
                </motion.span>
              </AnimatePresence>
            </div>
          </motion.div>

          <p className="absolute bottom-6 text-[10.5px] text-zinc-600">Click or press any key to skip</p>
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
