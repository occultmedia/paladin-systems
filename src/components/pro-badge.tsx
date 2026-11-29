/*
 * The plan badges: black with a short bar and the plan name, and a light sweep
 * that passes every few seconds (still when the visitor prefers reduced motion).
 *   Pro       lime bar and label, lime ring
 *   Standard  the same badge in silver: shown next to Standard accounts
 * Shown wherever a member sees their own account: header, account menu,
 * Settings, the Pro tab, and the request-access form.
 */

const SIZE = {
  xs: { box: "h-[15px] gap-0.5 px-1 text-[8.5px]", icon: 8 },
  sm: { box: "h-5 gap-1 px-1.5 text-[10px]", icon: 10 },
  md: { box: "h-7 gap-1.5 px-2.5 text-[12px]", icon: 13 },
} as const;

const TONE = {
  pro: { ring: "ring-lime/50", bar: "bg-lime", text: "text-lime", title: "Baseline Pro" },
  standard: { ring: "ring-zinc-400/50", bar: "bg-zinc-300", text: "text-zinc-100", title: "Baseline Standard" },
} as const;

function PlanBadge({ tone, size, label, className }: { tone: keyof typeof TONE; size: keyof typeof SIZE; label: string; className: string }) {
  const s = SIZE[size];
  const t = TONE[tone];
  return (
    <span
      className={`pro-badge relative isolate inline-flex shrink-0 select-none items-center overflow-hidden rounded-full bg-zinc-950 font-display font-bold uppercase leading-none tracking-[0.14em] ring-1 ${t.ring} ${s.box} ${className}`}
      title={t.title}
    >
      <span aria-hidden className={`block h-[0.62em] w-[2px] shrink-0 ${t.bar}`} />
      {label && <span className={t.text}>{label}</span>}
    </span>
  );
}

export function ProBadge({ size = "sm", label = "Pro", className = "" }: { size?: keyof typeof SIZE; label?: string; className?: string }) {
  return <PlanBadge tone="pro" size={size} label={label} className={className} />;
}

export function StandardBadge({ size = "sm", label = "Standard", className = "" }: { size?: keyof typeof SIZE; label?: string; className?: string }) {
  return <PlanBadge tone="standard" size={size} label={label} className={className} />;
}
