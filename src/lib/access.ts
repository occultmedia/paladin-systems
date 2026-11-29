/*
 * Requesting access (launch without a payment system, 29 November 2026).
 *
 *   1. Someone fills in /request-access: name, e-mail, who they are, the
 *      agency or brokerage they work for (not asked of investors), where they
 *      heard about Baseline, monthly or yearly.
 *   2. POST /api/request-access saves it in `access_requests` and e-mails them
 *      the confirmation with the payment details; the team gets a copy.
 *   3. Once they have paid, the team lets them in:
 *          python -m terminal_spider.access approve <email>     (scraper/)
 *      which invites the account (they set a password from the e-mail) and
 *      marks it a member (app_metadata.access = "member", see lib/plan.ts).
 *
 * Only Standard is sold for now; Pro stays locked (PRO_OPEN in lib/site.ts).
 */

import type { Role } from "./auth";
import type { Billing } from "./site";

export const HEARD_FROM = ["Google", "Instagram", "Facebook", "LinkedIn", "A colleague or friend", "An agency or brokerage", "An event", "Other"] as const;
export type HeardFrom = (typeof HEARD_FROM)[number];

export const REQUEST_ROLES: { value: Role; label: string }[] = [
  { value: "Agent", label: "An agent" },
  { value: "Brokerage", label: "A broker" },
  { value: "Investor", label: "An investor" },
];

export interface AccessRequest {
  full_name: string;
  email: string;
  role: Role;
  company?: string;
  heard_from: HeardFrom;
  heard_other?: string;
  phone?: string;
  billing: Billing;
}

export type AccessResult = { ok: true; emailed: boolean } | { ok: false; error: string };

/** Checks a request the same way on both sides (the table checks it again). */
export function checkRequest(r: Partial<AccessRequest>): string | null {
  if (!r.full_name || r.full_name.trim().length < 2) return "Add your full name.";
  if (!r.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email.trim())) return "Enter a valid e-mail address.";
  if (!REQUEST_ROLES.some((x) => x.value === r.role)) return "Choose who you are.";
  if (r.role !== "Investor" && (!r.company || r.company.trim().length < 2)) return "Add the agency or brokerage you work for.";
  if (!r.heard_from || !(HEARD_FROM as readonly string[]).includes(r.heard_from)) return "Tell us where you heard about Baseline.";
  if (r.heard_from === "Other" && !r.heard_other?.trim()) return "Tell us where you heard about Baseline.";
  if (r.billing !== "monthly" && r.billing !== "yearly") return "Choose monthly or yearly.";
  if ((r.full_name?.length ?? 0) > 120 || (r.company?.length ?? 0) > 160 || (r.heard_other?.length ?? 0) > 200 || (r.phone?.length ?? 0) > 40)
    return "One of the fields is too long.";
  return null;
}
