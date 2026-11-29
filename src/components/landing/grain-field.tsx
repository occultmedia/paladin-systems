"use client";

/*
 * Brand backdrop: a grainy lime-to-black gradient with slow-drifting light
 * particles. The gradient and grain are CSS; the particles are one small
 * canvas that only animates while it is on screen and stays still for
 * prefers-reduced-motion. Place it as the first child of a `relative
 * overflow-hidden` container; it sits behind everything (-z-0, pointer-events
 * off).
 */

import { useEffect, useRef } from "react";

type Variant = "rise" | "corner" | "band" | "ink" | "frost";

function Particles({ density = 0.00009, desktopOnly = false }: { density?: number; /** not drawn at all on touch screens */ desktopOnly?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    // desktop only: phones and tablets keep a plain surface (no canvas work at all; they heat up)
    if (desktopOnly && window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;
    // still for reduced motion, and on touch screens (phones heat up drawing every frame)
    const still = window.matchMedia("(prefers-reduced-motion: reduce), (hover: none) and (pointer: coarse)").matches;

    let w = 0;
    let h = 0;
    let dots: Array<{ x: number; y: number; r: number; vy: number; vx: number; a: number; tw: number; lime: boolean }> = [];
    const seed = () => {
      const n = Math.max(24, Math.round(w * h * density));
      dots = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() < 0.85 ? 0.6 + Math.random() * 0.9 : 1.6 + Math.random() * 1.2,
        vy: -(0.06 + Math.random() * 0.22),
        vx: (Math.random() - 0.5) * 0.08,
        a: 0.25 + Math.random() * 0.6,
        tw: Math.random() * Math.PI * 2,
        lime: Math.random() < 0.55,
      }));
    };
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };

    let last = 0;
    const draw = (t: number) => {
      // move by the time passed, so drawing at 30 frames a second keeps the same speed
      const step = last ? Math.min(4, (t - last) / 16.7) : 1;
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        if (!still) {
          d.y += d.vy * step;
          d.x += d.vx * step;
          if (d.y < -4) {
            d.y = h + 4;
            d.x = Math.random() * w;
          }
          if (d.x < -4) d.x = w + 4;
          if (d.x > w + 4) d.x = -4;
        }
        const twinkle = still ? 1 : 0.65 + 0.35 * Math.sin(t / 900 + d.tw);
        ctx.globalAlpha = d.a * twinkle;
        ctx.fillStyle = d.lime ? "#C8FF94" : "#FFFFFF";
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        if (d.r > 1.5) {
          // a soft halo on the few larger particles
          ctx.globalAlpha = d.a * twinkle * 0.18;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    let raf = 0;
    let running = false;
    const loop = (t: number) => {
      if (t - last >= 32) draw(t); // at most ~30 redraws a second: the drift is slow, the eye can't tell
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || still) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    size();
    draw(0);
    const ro = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { threshold: 0 });
    io.observe(canvas);
    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
    };
  }, [density, desktopOnly]);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />;
}

/*
 * Frosted dark glass (29 November 2026), for the top of the dashboard: large,
 * soft lime and graphite lights, diffused as if seen through frosted glass, with
 * a faint top sheen. Everything is fixed to the screen (background-attachment:
 * fixed), so the stacked bands at the top (bar, AI Signal, page header) read as
 * one continuous pane; nothing moves, so it costs nothing per frame.
 */
const FROST: React.CSSProperties = {
  backgroundColor: "#0A0B0A",
  backgroundImage: [
    "linear-gradient(180deg, rgb(255 255 255 / 0.045) 0%, rgb(255 255 255 / 0.012) 22%, transparent 45%)",
    "radial-gradient(48vw 38vh at 10% -6%, rgb(172 250 104 / 0.13), transparent 70%)",
    "radial-gradient(40vw 34vh at 92% 4%, rgb(160 170 165 / 0.10), transparent 70%)",
    "radial-gradient(36vw 30vh at 64% 42%, rgb(172 250 104 / 0.05), transparent 72%)",
    "radial-gradient(60vw 50vh at 30% 70%, rgb(90 100 95 / 0.07), transparent 75%)",
  ].join(", "),
  backgroundAttachment: "fixed",
};

export function GrainField({ variant = "rise", className = "", particles = true }: { variant?: Variant; className?: string; /** false: no floating specks; "desktop": specks on desktop only, none on touch screens */ particles?: boolean | "desktop" }) {
  const glow = {
    // lime rising from the bottom centre, ink at the top (hero window backdrop)
    rise: "radial-gradient(150% 115% at 50% 100%, #ACFA68 0%, #8ED653 16%, #4C7F24 34%, #1D2C10 56%, #0B0D08 82%)",
    // lime from the bottom-right corner (closing band)
    corner: "radial-gradient(90% 120% at 100% 110%, #ACFA68 0%, #5E9A33 20%, #22380F 42%, #0F140A 66%, #0A0B08 100%)",
    // a wide, low lime light under a dark band; text on top stays white-on-dark (dashboard page headers)
    band: "radial-gradient(70% 140% at 78% 135%, #ACFA68 0%, #6BAE3B 18%, #2A4515 40%, #111709 64%, #0A0B08 88%)",
    // no lime, just ink with grain and particles (top bars, panels, small cards)
    ink: "linear-gradient(#0A0B08, #0A0B08)",
    // frosted dark glass (dashboard top): soft lime and graphite light diffused behind frost (FROST below)
    frost: "#0A0B0A",
  }[variant];
  const frost = variant === "frost";
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0" style={frost ? FROST : { background: glow }} />
      {/* a second, softer light so the gradient never looks flat */}
      {variant !== "ink" && !frost && (
        <div className="absolute inset-0 opacity-60 mix-blend-screen" style={{ background: "radial-gradient(60% 50% at 18% 0%, rgb(172 250 104 / 0.16), transparent 70%)" }} />
      )}
      {particles && <Particles density={variant === "ink" || variant === "frost" ? 0.00006 : 0.00009} desktopOnly={particles === "desktop"} />}
      {/* film grain over everything; on frost a finer, quieter static */}
      <div className={`hero-grain absolute inset-0 mix-blend-overlay ${frost ? "opacity-[0.35]" : "opacity-[0.55]"}`} />
      <div className={`hero-grain absolute inset-0 ${frost ? "opacity-[0.07]" : "opacity-[0.12]"}`} />
    </div>
  );
}
