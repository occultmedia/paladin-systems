"use client";

/*
 * Members only (launch, 29 November 2026): the dashboard opens for an account
 * the team has let in after payment (lib/plan.ts useAccess). Signed out goes
 * to log in; signed in but not let in yet sees that the request is pending.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GoodbyeHost, WelcomeSplash, doneWelcome, signOutWithGoodbye, takeWelcome } from "./welcome-splash";
import { Clock, LogOut } from "lucide-react";
import { Wordmark } from "@/components/logo";
import { authConfigured, useUser } from "@/lib/auth";
import { useAccess } from "@/lib/plan";
import { CONTACT_EMAIL } from "@/lib/site";

export function AccessGate({ children }: { children: React.ReactNode }) {
  const access = useAccess();
  const router = useRouter();
  const { user } = useUser();
  useEffect(() => {
    if (authConfigured && access === "signed-out") router.replace("/login?next=terminal");
  }, [access, router]);

  // the welcome screen after logging in, over the dashboard while it loads
  // (takeWelcome reads the note once per page load and caches it, so asking here is safe)
  const [dismissed, setDismissed] = useState(false);
  const welcome = access === "member" && !dismissed && takeWelcome();

  if (!authConfigured || access === "member")
    return (
      <>
        {children}
        <GoodbyeHost />
        {welcome && (
          <WelcomeSplash
            onDone={() => {
              doneWelcome();
              setDismissed(true);
            }}
          />
        )}
      </>
    );
  if (access !== "pending") return <div className="min-h-screen bg-[#0B0C0A]" />;

  return (
    <>
    <GoodbyeHost />
    <div className="grid min-h-dvh place-items-center bg-zinc-950 px-5 font-sans text-zinc-300 antialiased">
      <div className="w-full max-w-[440px] rounded-2xl border border-white/10 bg-white/[0.04] p-7 text-center shadow-2xl shadow-black/40 backdrop-blur-xl">
        <Link href="/" aria-label="Baseline home" className="inline-flex">
          <Wordmark tone="white" />
        </Link>
        <span className="mx-auto mt-7 grid size-12 place-items-center rounded-2xl bg-lime text-zinc-950">
          <Clock size={22} strokeWidth={1.75} />
        </span>
        <h1 className="mt-5 font-display text-[24px] font-bold tracking-tight text-white">Your access is on its way</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-zinc-400">
          We have your request{user?.email ? <> for <b className="text-zinc-200">{user.email}</b></> : null}. Your account opens as soon as your payment is in; the payment details are in the e-mail we sent you.
        </p>
        <p className="mt-4 text-[13px] text-zinc-500">
          Paid already, or no e-mail? Write to{" "}
          <a className="font-semibold text-zinc-200 underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}?subject=Baseline%20access`}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
        <button
          type="button"
          onClick={signOutWithGoodbye}
          className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[12.5px] font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut size={13} strokeWidth={1.75} /> Sign out
        </button>
      </div>
    </div>
    </>
  );
}
