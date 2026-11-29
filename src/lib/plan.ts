"use client";

/*
 * Which plan a member is on, how they are billed, and asking to move to Pro.
 *
 * The plan that unlocks Pro is `app_metadata.plan` on the Supabase account.
 * Only the server (service role) can write app_metadata, so a member cannot
 * give themselves Pro from the browser. It is set to "pro" once the Pro
 * payment is received; anything else is Standard.
 *
 * `user_metadata.requested_plan` is what the member asked for (at sign-up or
 * with "Upgrade to Pro" in Settings). It unlocks nothing on its own.
 * `user_metadata.billing_cycle` is how they want to be billed, monthly or
 * yearly (older accounts kept it in `user_metadata.plan`).
 *
 * Launch (29 November 2026): Pro is locked for everyone while PRO_OPEN
 * (lib/site.ts) is off, so every account reads as Standard here, even one
 * whose app_metadata says "pro". The social media and Airbnb tables, when they
 * exist, must check (auth.jwt() -> 'app_metadata' ->> 'plan') = 'pro'.
 *
 * Access: the dashboard is for members only. `app_metadata.access = "member"`
 * is set by the server once the member has paid (scraper/terminal_spider/access.py),
 * the same field the database checks in public.is_member() (auctions).
 */

import { useCallback, useEffect, useState } from "react";
import { supabase, useUser } from "./auth";
import { PRO_OPEN, billingOf, planOf, type Billing, type Plan } from "./site";

// A login carries the app_metadata it was issued with until it renews itself
// (up to an hour). Ask the server for the account once per page load, so a plan
// set there (Pro paid, or given by hand) shows on the next visit. This reads the
// account only; it never renews the login (that is the auth library's job, and
// renewing it from here as well made the two clash).
let fresh: { id: string; plan: unknown; access: unknown } | null = null;
const freshListeners = new Set<() => void>();

/** The account as the server has it now (app_metadata), re-read once per page load. */
function useFreshAccount() {
  const { user, ready } = useUser();
  const [, rerender] = useState(0);
  useEffect(() => {
    const sb = supabase();
    if (!user || !sb) return;
    const bump = () => rerender((n) => n + 1);
    freshListeners.add(bump);
    if (fresh?.id !== user.id) {
      fresh = { id: user.id, plan: undefined, access: undefined };
      sb.auth.getUser().then(({ data }) => {
        if (data.user?.id !== user.id) return;
        const meta = data.user.app_metadata as { plan?: unknown; access?: unknown };
        fresh = { id: user.id, plan: meta.plan ?? null, access: meta.access ?? null };
        freshListeners.forEach((f) => f());
      });
    }
    return () => {
      freshListeners.delete(bump);
    };
  }, [user]);
  const server = user && fresh?.id === user.id && fresh.plan !== undefined ? fresh : null;
  const issued = user?.app_metadata as { plan?: unknown; access?: unknown } | undefined;
  return {
    user,
    ready,
    /** false until the fresh read is back (the issued login may be up to an hour old) */
    checked: Boolean(server),
    plan: server ? server.plan : issued?.plan,
    access: server ? server.access : issued?.access,
  };
}

/**
 * Whether the signed-in account may use the dashboard.
 *   "loading"  still finding out
 *   "signed-out"
 *   "pending"  signed in, but not let in yet (requested, not paid)
 *   "member"
 */
export type Access = "loading" | "signed-out" | "pending" | "member";
export function useAccess(): Access {
  const a = useFreshAccount();
  if (!a.ready) return "loading";
  if (!a.user) return "signed-out";
  if (a.access === "member" || a.plan === "pro") return "member";
  return a.checked ? "pending" : "loading";
}

export function usePlan() {
  const { user, plan: rawPlan } = useFreshAccount();
  const plan: Plan = PRO_OPEN ? planOf(rawPlan) : "standard";
  const meta = user?.user_metadata as { requested_plan?: unknown; requested_plan_at?: string; billing_cycle?: unknown; plan?: unknown } | undefined;
  const billing: Billing = billingOf(meta?.billing_cycle ?? meta?.plan);
  const requested = plan !== "pro" && meta?.requested_plan === "pro" ? (meta.requested_plan_at ?? "") : null;

  const update = useCallback(
    async (data: Record<string, unknown>) => {
      const sb = supabase();
      if (!user || !sb) throw new Error("Sign in first.");
      const { error } = await sb.auth.updateUser({ data });
      if (error) throw new Error(error.message);
    },
    [user],
  );
  const requestPro = useCallback(() => update({ requested_plan: "pro", requested_plan_at: new Date().toISOString() }), [update]);
  const setBilling = useCallback((b: Billing) => update({ billing_cycle: b }), [update]);

  return {
    plan,
    billing,
    isPro: plan === "pro",
    signedIn: Boolean(user),
    /** ISO time the upgrade was asked for, "" if unknown, null if not asked */
    requested,
    requestPro,
    setBilling,
  };
}
