"use client";

import { RunLine } from "@/components/run-line";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { DROP, DROP_SOFT, drawer, drop } from "@/lib/motion";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Mail } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { AIBadge, AIMarketScan, Spotlight, type ScanRow } from "@/components/ai/ai-visuals";
import { Wordmark } from "@/components/logo";
import { LoginCurtain, markWelcome } from "@/components/dashboard/welcome-splash";
import { StandardBadge } from "@/components/pro-badge";
import { HEARD_FROM, REQUEST_ROLES, checkRequest, type AccessRequest, type AccessResult, type HeardFrom } from "@/lib/access";
import { logIn, sendReset, supabase, updatePassword, type AuthResult, type Role } from "@/lib/auth";
import { BILLING_LABEL, BILLING_ORDER, CONTACT_EMAIL, PER, PLANS, yearlySavings, type Billing } from "@/lib/site";


/* ── layout ─────────────────────────────────────────────────────────────── */

export function AuthShell({
  children,
  rows,
  total,
  headline,
}: {
  children: React.ReactNode;
  rows: ScanRow[];
  total: number;
  headline: string;
}) {
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-white font-sans text-zinc-800 antialiased lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-5 py-5 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Baseline home">
            <Wordmark />
          </Link>
          <Link href="/" className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-950">
            <ArrowLeft size={14} strokeWidth={2} className="transition-transform group-hover:-translate-x-0.5" />
            Back to site
          </Link>
        </div>
        <motion.main
          id="main"
          initial={{ opacity: 0, y: 18, scale: 0.97, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          transition={{ ...DROP_SOFT, opacity: { duration: 0.4 }, filter: { duration: 0.5 } }}
          className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-12"
        >
          {children}
        </motion.main>
        <p className="text-center text-[11.5px] text-zinc-400 lg:text-left">© 2026 Baseline by Sequence Data · Aruba</p>
      </div>

      <Spotlight className="relative hidden overflow-hidden border-l border-zinc-200 bg-zinc-50 lg:sticky lg:top-0 lg:block lg:h-dvh">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-80 [background-image:radial-gradient(rgb(10_10_10/0.07)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
        />
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          transition={{ ...DROP_SOFT, delay: 0.15, opacity: { duration: 0.45, delay: 0.15 }, filter: { duration: 0.55, delay: 0.15 } }}
          className="relative flex h-full flex-col justify-center px-12 py-16 xl:px-20"
        >
          <AIBadge />
          <h2 className="mt-6 max-w-[18ch] font-display text-[34px] font-bold leading-[1.08] tracking-tight text-zinc-950 xl:text-[40px]">
            Baseline read {total} Aruba listings this morning.
          </h2>
          <p className="mt-4 max-w-[46ch] text-[15px] leading-relaxed text-zinc-600">
            Every listing is checked against its comps, its price history and its status, then explained in plain English.
          </p>
          <AIMarketScan rows={rows} total={total} headline={headline} className="mt-10 max-w-[520px]" />
          <ul className="mt-10 grid max-w-[520px] grid-cols-3 gap-4 border-t border-zinc-200 pt-6 text-[12.5px] text-zinc-600">
            {["Daily market briefing", "AI note on every listing", "Watchlist and client leads"].map((t) => (
              <li key={t} className="flex gap-2">
                <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-zinc-950">
                  <Check size={10} strokeWidth={3} className="text-lime" />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </motion.div>
      </Spotlight>
    </div>
  );
}

/* ── fields ─────────────────────────────────────────────────────────────── */

const inputCls =
  "h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 text-[15px] text-zinc-950 outline-none transition-[border-color,box-shadow] placeholder:text-zinc-400 hover:border-zinc-300 focus:border-zinc-950 focus:shadow-[0_0_0_4px_rgb(172_250_104/0.5)]";

function Field({ label, children, hint }: { label: string; children: (id: string) => React.ReactNode; hint?: React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-zinc-800">
          {label}
        </label>
        {hint}
      </div>
      {children(id)}
    </div>
  );
}

function PasswordInput({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        required
        minLength={8}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} pr-12`}
        placeholder="At least 8 characters"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
      >
        {show ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
      </button>
    </div>
  );
}

function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

function Strength({ pw }: { pw: string }) {
  const s = strength(pw);
  const label = ["Too short", "Weak", "Fair", "Good", "Strong"][s];
  return (
    <div className="mt-2 flex items-center gap-3" aria-live="polite">
      <div className="grid flex-1 grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <motion.span
            key={i}
            className="h-1 rounded-full bg-zinc-100"
            animate={{ backgroundColor: i < s ? (s >= 3 ? "#1F7A45" : s === 2 ? "#E08A1E" : "#D64545") : "#F4F4F5" }}
            transition={{ duration: 0.3 }}
          />
        ))}
      </div>
      <span className="w-16 text-right text-[11.5px] text-zinc-500">{pw ? label : ""}</span>
    </div>
  );
}

function SubmitButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="shine group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 font-display text-[15px] font-semibold text-lime transition-[background-color,transform] hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80"
    >
      <RunLine speed={4} glow={4} />
      {busy ? (
        <span className="size-4 animate-spin rounded-full border-2 border-mint border-t-transparent" />
      ) : (
        <>
          {children}
          <ArrowRight size={16} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}

function Notice({ result }: { result: AuthResult | null }) {
  return (
    <AnimatePresence>
      {result && !result.ok && (
        <motion.div
          {...drop(drawer)}
          className="overflow-hidden"
          role="alert"
        >
          {result.error === "not-configured" ? (
            <p className="mt-4 rounded-xl border border-mint-deep bg-mint-soft px-4 py-3 text-[13px] leading-relaxed text-zinc-800">
              Accounts open very soon. For early access, email{" "}
              <a className="font-semibold underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}?subject=Baseline%20early%20access`}>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          ) : (
            <p className="mt-4 rounded-xl border border-[#F3C9C9] bg-[#FDF2F2] px-4 py-3 text-[13px] text-[#9B2C2C]">{result.error}</p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Done({ title, body }: { title: string; body: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.94, y: 12, filter: "blur(8px)" }} animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }} transition={{ ...DROP_SOFT, opacity: { duration: 0.3 }, filter: { duration: 0.4 } }} className="text-center">
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ ...DROP, delay: 0.12 }}
        className="mx-auto grid size-14 place-items-center rounded-2xl bg-zinc-950 text-lime"
      >
        <Mail size={24} strokeWidth={1.75} />
      </motion.span>
      <h1 className="mt-6 font-display text-[28px] font-bold tracking-tight text-zinc-950">{title}</h1>
      <p className="mt-3 text-[14.5px] leading-relaxed text-zinc-600">{body}</p>
    </motion.div>
  );
}

/* ── log in ─────────────────────────────────────────────────────────────── */

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);
  const [curtain, setCurtain] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const r = await logIn(email, password);
    setBusy(false);
    if (r.ok) {
      markWelcome();
      return setCurtain(true); // fade to dark, then open the dashboard (and the welcome)
    }
    setResult(r);
  };

  return (
    <>
      {curtain && <LoginCurtain onDark={() => router.push("/dashboard?tab=listings")} />}
      <h1 className="font-display text-[32px] font-bold tracking-tight text-zinc-950">Welcome back</h1>
      <p className="mt-2 text-[15px] text-zinc-500">Log in to see today&apos;s market briefing.</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <Field label="Email">
          {(id) => <input id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@agency.aw" />}
        </Field>
        <Field
          label="Password"
          hint={
            <Link href="/forgot-password" className="text-[12.5px] font-medium text-zinc-500 transition-colors hover:text-zinc-950">
              Forgot password?
            </Link>
          }
        >
          {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="current-password" />}
        </Field>
        <SubmitButton busy={busy}>Log in</SubmitButton>
        <Notice result={result} />
      </form>
      <p className="mt-8 text-center text-[14px] text-zinc-500">
        New to Baseline?{" "}
        <Link href="/request-access" className="font-semibold text-zinc-950 underline-offset-4 hover:underline">
          Request access
        </Link>
      </p>
    </>
  );
}

/* ── forgot password ────────────────────────────────────────────────────── */

const BackToLogin = () => (
  <Link href="/login" className="font-semibold text-zinc-950 underline-offset-4 hover:underline">
    Back to log in
  </Link>
);

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);

  if (sent)
    return (
      <Done
        title="Check your inbox"
        body={
          <>
            If an account exists for <b className="text-zinc-950">{email}</b>, a link to choose a new password is on its way. It works once and
            expires after an hour. Nothing there? Check your spam folder, or{" "}
            <button type="button" className="font-semibold text-zinc-950 underline underline-offset-2" onClick={() => setSent(false)}>
              send it again
            </button>
            .
          </>
        }
      />
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const r = await sendReset(email);
    setBusy(false);
    if (r.ok) return setSent(true);
    setResult(r);
  };

  return (
    <>
      <h1 className="font-display text-[32px] font-bold tracking-tight text-zinc-950">Forgot your password?</h1>
      <p className="mt-2 text-[15px] text-zinc-500">Enter the email you signed up with and we will send you a link to choose a new one.</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <Field label="Email">
          {(id) => <input id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@agency.aw" />}
        </Field>
        <SubmitButton busy={busy}>Send reset link</SubmitButton>
        <Notice result={result} />
      </form>
      <p className="mt-8 text-center text-[14px] text-zinc-500">
        Remembered it? <BackToLogin />
      </p>
    </>
  );
}

/* ── choose a new password (opened from the reset email) ───────────────── */

type ResetState = "checking" | "ready" | "invalid" | "done";

/** Error Supabase put in the link (expired or already used), if any. */
function linkError(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1));
  const code = params.get("error_code") ?? params.get("error");
  if (!code) return null;
  return code === "otp_expired" ? "This reset link has expired or was already used." : (params.get("error_description")?.replace(/\+/g, " ") ?? "This reset link is not valid.");
}

export function ResetPasswordForm() {
  const router = useRouter();
  const [state, setState] = useState<ResetState>("checking");
  const [why, setWhy] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);

  useEffect(() => {
    const sb = supabase();
    const err = sb ? linkError() : "Accounts are not set up yet.";
    if (!sb || err) {
      const t = window.setTimeout(() => {
        setWhy(err);
        setState("invalid");
      }, 0);
      return () => window.clearTimeout(t);
    }
    let live = true;
    // The reset link signs the member in (PASSWORD_RECOVERY); supabase-js reads the token from the URL.
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (!live) return;
      if (event === "PASSWORD_RECOVERY" || (session && event === "SIGNED_IN")) setState((s) => (s === "done" ? s : "ready"));
    });
    // Give the URL token a moment to be exchanged, then decide.
    const t = window.setTimeout(async () => {
      const { data } = await sb.auth.getSession();
      if (live) setState((s) => (s !== "checking" ? s : data.session ? "ready" : "invalid"));
    }, 1200);
    return () => {
      live = false;
      window.clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setResult({ ok: false, error: "The two passwords do not match." });
    if (strength(password) < 2) return setResult({ ok: false, error: "Choose a stronger password: at least 8 characters, mixing letters with numbers or symbols." });
    setBusy(true);
    setResult(null);
    const r = await updatePassword(password);
    setBusy(false);
    if (!r.ok) return setResult(r);
    setState("done");
    window.history.replaceState(null, "", "/reset-password");
    markWelcome();
    window.setTimeout(() => router.push("/dashboard?tab=listings"), 2500);
  };

  if (state === "checking")
    return (
      <div className="flex flex-col items-center gap-4 text-center" aria-live="polite">
        <span className="size-6 animate-spin rounded-full border-2 border-zinc-950 border-t-transparent" />
        <p className="text-[14.5px] text-zinc-500">Checking your reset link…</p>
      </div>
    );

  if (state === "invalid")
    return (
      <>
        <h1 className="font-display text-[32px] font-bold tracking-tight text-zinc-950">Link not valid</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-zinc-600">
          {why ?? "Open this page from the link in your reset email."} Reset links work once and expire after an hour, so request a new one.
        </p>
        <Link
          href="/forgot-password"
          className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 font-display text-[15px] font-semibold text-lime transition-colors hover:bg-zinc-800"
        >
          Send a new link <ArrowRight size={16} strokeWidth={2} />
        </Link>
        <p className="mt-8 text-center text-[14px] text-zinc-500">
          <BackToLogin />
        </p>
      </>
    );

  if (state === "done")
    return (
      <motion.div initial={{ opacity: 0, scale: 0.94, y: 12, filter: "blur(8px)" }} animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }} transition={{ ...DROP_SOFT, opacity: { duration: 0.3 }, filter: { duration: 0.4 } }} className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-zinc-950 text-lime">
          <Check size={24} strokeWidth={2.2} />
        </span>
        <h1 className="mt-6 font-display text-[28px] font-bold tracking-tight text-zinc-950">Password updated</h1>
        <p className="mt-3 text-[14.5px] leading-relaxed text-zinc-600">You are signed in. Taking you to the dashboard…</p>
      </motion.div>
    );

  return (
    <>
      <h1 className="font-display text-[32px] font-bold tracking-tight text-zinc-950">Choose a new password</h1>
      <p className="mt-2 text-[15px] text-zinc-500">You will use it the next time you log in.</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <Field label="New password">
          {(id) => (
            <>
              <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="new-password" />
              <Strength pw={password} />
            </>
          )}
        </Field>
        <Field label="Confirm new password">{(id) => <PasswordInput id={id} value={confirm} onChange={setConfirm} autoComplete="new-password" />}</Field>
        <SubmitButton busy={busy}>Save new password</SubmitButton>
        <Notice result={result} />
      </form>
      <p className="mt-8 text-center text-[14px] text-zinc-500">
        <BackToLogin />
      </p>
    </>
  );
}

/* ── request access ─────────────────────────────────────────────────────
 * Accounts open on request while there is no payment system: the form
 * sends a request (lib/access.ts), the e-mail that follows has the payment
 * details, and the team invites the account once it is paid. Standard only.
 */

export function RequestAccessForm({ initialBilling = "monthly" }: { initialBilling?: Billing }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Agent");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [heard, setHeard] = useState<HeardFrom | "">("");
  const [heardOther, setHeardOther] = useState("");
  const [billing, setBilling] = useState<Billing>(initialBilling);
  const [website, setWebsite] = useState(""); // hidden from people; a bot fills it in
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);
  const [sent, setSent] = useState<{ emailed: boolean } | null>(null);
  const investor = role === "Investor";

  if (sent)
    return (
      <Done
        title="Request received"
        body={
          <>
            Thank you, {name.trim().split(/\s+/)[0]}. {sent.emailed ? "We sent" : "We will send"} the confirmation and payment details to{" "}
            <b className="text-zinc-950">{email.trim()}</b>. Once your payment is in, we open your account and e-mail you a link to set your password.
          </>
        }
      />
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const req: AccessRequest = {
      full_name: name.trim(),
      email: email.trim(),
      role,
      company: company.trim() || undefined,
      heard_from: heard as HeardFrom,
      heard_other: heard === "Other" ? heardOther.trim() : undefined,
      phone: phone.trim() || undefined,
      billing,
    };
    const problem = checkRequest(req);
    if (problem) return setResult({ ok: false, error: problem });
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/request-access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...req, website }) });
      const out = (await res.json()) as AccessResult;
      if (out.ok) setSent({ emailed: out.emailed });
      else setResult({ ok: false, error: out.error });
    } catch {
      setResult({ ok: false, error: `Could not send your request. Try again, or e-mail ${CONTACT_EMAIL}.` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="font-display text-[32px] font-bold tracking-tight text-zinc-950">Request access</h1>
      <p className="mt-2 text-[15px] text-zinc-500">Open to agents, brokers and investors in Aruba. Tell us who you are and we&apos;ll e-mail you the payment details; your account opens as soon as it&apos;s paid.</p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <Field label="Full name">
          {(id) => <input id={id} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Maria Croes" />}
        </Field>
        <Field label="E-mail">
          {(id) => <input id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@agency.aw" />}
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-zinc-800">I am</legend>
          <div className="relative grid grid-cols-3 rounded-xl bg-zinc-100 p-1">
            {REQUEST_ROLES.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={role === r.value}
                onClick={() => setRole(r.value)}
                className={`relative h-9 rounded-lg text-[13px] font-semibold transition-colors ${role === r.value ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-800"}`}
              >
                {role === r.value && <motion.span layoutId="role-pill" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className="relative">{r.label}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <AnimatePresence initial={false}>
          {!investor && (
            <motion.div {...drop(drawer)} className="overflow-hidden">
              <Field label={role === "Brokerage" ? "Brokerage you work for" : "Agency or brokerage you work for"}>
                {(id) => <input id={id} required autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className={inputCls} placeholder="Brightwater Realty" />}
              </Field>
            </motion.div>
          )}
        </AnimatePresence>

        <Field label="WhatsApp or mobile" hint={<span className="text-[12px] text-zinc-400">Optional</span>}>
          {(id) => <input id={id} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="+297 560 0000" />}
        </Field>

        <Field label="Where did you hear about us?">
          {(id) => (
            <select id={id} required value={heard} onChange={(e) => setHeard(e.target.value as HeardFrom)} className={`${inputCls} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2214%22 height=%2214%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2371717a%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_1rem_center] bg-no-repeat pr-10 ${heard ? "" : "text-zinc-400"}`}>
              <option value="" disabled>
                Choose one
              </option>
              {HEARD_FROM.map((h) => (
                <option key={h} value={h} className="text-zinc-950">
                  {h}
                </option>
              ))}
            </select>
          )}
        </Field>
        {heard === "Other" && (
          <Field label="Tell us where">
            {(id) => <input id={id} required value={heardOther} onChange={(e) => setHeardOther(e.target.value)} className={inputCls} placeholder="A podcast, a newsletter…" />}
          </Field>
        )}

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-zinc-800">Plan</legend>
          <div className="rounded-xl border border-zinc-950 p-4 shadow-[0_0_0_3px_rgb(172_250_104/0.5)]">
            <div className="flex items-center justify-between gap-3">
              <StandardBadge size="sm" />
              <div role="radiogroup" aria-label="Billing" className="inline-flex rounded-full bg-zinc-100 p-1 text-[12px] font-semibold">
                {BILLING_ORDER.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={billing === c}
                    onClick={() => setBilling(c)}
                    className={`rounded-full px-3 py-1 transition-colors ${billing === c ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"}`}
                  >
                    {BILLING_LABEL[c]}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-3 font-display text-[22px] font-bold leading-none tracking-tight text-zinc-950">
              ${PLANS.standard.price[billing].toLocaleString("en-US")}
              <span className="text-[12px] font-semibold text-zinc-500">/{PER[billing]}</span>
            </p>
            <p className="mt-1.5 text-[11.5px] leading-snug text-zinc-500">
              {PLANS.standard.blurb}
              {billing === "yearly" && <span className="block font-semibold text-zinc-700">Saves ${yearlySavings("standard")} a year</span>}
            </p>
          </div>
        </fieldset>

        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" />

        <SubmitButton busy={busy}>Request access</SubmitButton>
        <Notice result={result} />
        <p className="text-center text-[12px] text-zinc-400">You won&apos;t be charged now. Payment details follow by e-mail.</p>
      </form>
      <p className="mt-6 text-center text-[14px] text-zinc-500">
        Already a member?{" "}
        <Link href="/login" className="font-semibold text-zinc-950 underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
