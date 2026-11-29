/*
 * POST /api/request-access   body: AccessRequest (lib/access.ts)
 *
 * Saves the request in `access_requests` (RLS: anyone may add one, nobody may
 * read them through the API) and, when e-mail is set up, sends:
 *   - to the person: the confirmation, with how to pay;
 *   - to the team (ACCESS_NOTIFY_EMAIL, else CONTACT_EMAIL): the request.
 *
 * E-mail goes through Resend. Set in Vercel (Production):
 *   RESEND_API_KEY        the Resend API key
 *   ACCESS_EMAIL_FROM     a sender on a domain verified in Resend,
 *                         e.g. "Baseline <access@sequencedata.aw>"
 *   PAYMENT_DETAILS       how to pay, as you want it in the e-mail (plain text,
 *                         line breaks kept): bank, account name and number,
 *                         reference to use. Entered by you, never in the code.
 *   ACCESS_NOTIFY_EMAIL   (optional) where the team copy goes
 * Without RESEND_API_KEY the request is still saved and the page says the
 * payment details follow by e-mail; the team sends them by hand.
 */

import { createClient } from "@supabase/supabase-js";
import { checkRequest, type AccessRequest } from "@/lib/access";
import { CONTACT_EMAIL, PLANS, SITE_URL, fmtPlanPrice } from "@/lib/site";

const ROLE_LABEL: Record<string, string> = { Agent: "Agent", Brokerage: "Broker", Investor: "Investor" };

// best effort against a script filling the form in a loop (per server instance)
const recent = new Map<string, number[]>();
function tooMany(key: string) {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  hits.push(now);
  recent.set(key, hits);
  return hits.length > 5;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function send(to: string, subject: string, text: string, html: string, replyTo?: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.ACCESS_EMAIL_FROM;
  if (!key || !from) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) console.error("request-access: e-mail not sent", res.status, (await res.text()).slice(0, 300));
  return res.ok;
}

function confirmation(r: AccessRequest) {
  const price = fmtPlanPrice("standard", r.billing);
  const pay = (process.env.PAYMENT_DETAILS ?? "").trim();
  const first = r.full_name.trim().split(/\s+/)[0];
  const lines = [
    `Hi ${first},`,
    "",
    `Thank you for requesting access to Baseline. We have your request for ${PLANS.standard.name} (${price}).`,
    "",
    ...(pay
      ? ["How to pay", pay, "", "Once your payment is in, we open your account and send you a link to set your password."]
      : ["We will send you the payment details shortly. Once your payment is in, we open your account and send you a link to set your password."]),
    "",
    `Questions? Reply to this e-mail or write to ${CONTACT_EMAIL}.`,
    "",
    "Baseline · Aruba real estate market intelligence",
    SITE_URL,
  ];
  const text = lines.join("\n");
  const block = (s: string) => esc(s).replace(/\n/g, "<br>");
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#18181b;max-width:560px">
<p>Hi ${esc(first)},</p>
<p>Thank you for requesting access to <b>Baseline</b>. We have your request for <b>${PLANS.standard.name}</b> (${esc(price)}).</p>
${
  pay
    ? `<p style="margin:20px 0 6px;font-weight:600">How to pay</p><div style="padding:14px 16px;border:1px solid #e4e4e7;border-radius:10px;background:#fafafa">${block(pay)}</div>
<p>Once your payment is in, we open your account and send you a link to set your password.</p>`
    : `<p>We will send you the payment details shortly. Once your payment is in, we open your account and send you a link to set your password.</p>`
}
<p>Questions? Reply to this e-mail or write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
<p style="color:#71717a;font-size:13px">Baseline · Aruba real estate market intelligence<br><a href="${SITE_URL}" style="color:#71717a">${SITE_URL.replace(/^https?:\/\//, "")}</a></p>
</div>`;
  return { text, html };
}

function teamCopy(r: AccessRequest, emailed: boolean) {
  const rows: [string, string][] = [
    ["Name", r.full_name],
    ["E-mail", r.email],
    ["Role", ROLE_LABEL[r.role] ?? r.role],
    ["Agency / brokerage", r.company?.trim() || "—"],
    ["Phone", r.phone?.trim() || "—"],
    ["Heard about us", r.heard_from === "Other" ? `Other: ${r.heard_other ?? ""}` : r.heard_from],
    ["Plan", `${PLANS.standard.name}, ${r.billing} (${fmtPlanPrice("standard", r.billing)})`],
    ["Payment details sent", emailed && process.env.PAYMENT_DETAILS ? "Yes, automatically" : "No: send them by hand"],
  ];
  const text = ["New Baseline access request", "", ...rows.map(([k, v]) => `${k}: ${v}`), "", "Once paid, approve with: python -m terminal_spider.access approve " + r.email].join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:14px;color:#18181b"><p><b>New Baseline access request</b></p><table cellpadding="4">${rows
    .map(([k, v]) => `<tr><td style="color:#71717a">${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join("")}</table><p style="color:#71717a">Once paid, approve with: <code>python -m terminal_spider.access approve ${esc(r.email)}</code></p></div>`;
  return { text, html };
}

export async function POST(req: Request) {
  let body: Partial<AccessRequest> & { website?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "Could not read the form." }, { status: 400 });
  }
  if (body.website) return Response.json({ ok: true, emailed: false }); // the hidden field only a bot fills in

  const r: AccessRequest = {
    full_name: String(body.full_name ?? "").trim(),
    email: String(body.email ?? "").trim().toLowerCase(),
    role: body.role as AccessRequest["role"],
    company: body.role === "Investor" ? String(body.company ?? "").trim() || undefined : String(body.company ?? "").trim(),
    heard_from: body.heard_from as AccessRequest["heard_from"],
    heard_other: body.heard_from === "Other" ? String(body.heard_other ?? "").trim() : undefined,
    phone: String(body.phone ?? "").trim() || undefined,
    billing: body.billing === "yearly" ? "yearly" : "monthly",
  };
  const problem = checkRequest(r);
  if (problem) return Response.json({ ok: false, error: problem }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (tooMany(ip) || tooMany(r.email)) return Response.json({ ok: false, error: "Too many requests. Try again in a few minutes." }, { status: 429 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return Response.json({ ok: false, error: "Requests open soon." }, { status: 503 });
  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await sb.from("access_requests").insert({
    full_name: r.full_name,
    email: r.email,
    role: r.role,
    company: r.company ?? null,
    heard_from: r.heard_from,
    heard_other: r.heard_other ?? null,
    phone: r.phone ?? null,
    billing: r.billing,
  });
  if (error) {
    console.error("request-access: not saved", error.message);
    return Response.json({ ok: false, error: "Could not send your request. Try again, or e-mail " + CONTACT_EMAIL + "." }, { status: 500 });
  }

  let emailed = false;
  try {
    const mail = confirmation(r);
    emailed = await send(r.email, "Your Baseline access request", mail.text, mail.html, process.env.ACCESS_NOTIFY_EMAIL || CONTACT_EMAIL);
    const team = teamCopy(r, emailed);
    await send(process.env.ACCESS_NOTIFY_EMAIL || CONTACT_EMAIL, `Access request: ${r.full_name}${r.company ? ` (${r.company})` : ""}`, team.text, team.html, r.email);
  } catch (e) {
    console.error("request-access: e-mail failed", e instanceof Error ? e.message : e);
  }
  return Response.json({ ok: true, emailed });
}
