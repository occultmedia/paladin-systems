"""
Access requests (launch without a payment system, 29 November 2026).

People request access on /request-access (src/lib/access.ts); the request lands
in `access_requests` and they get the payment details by e-mail. Once they have
paid, let them in from here (service key in scraper/.env):

    python -m terminal_spider.access list                 # requests not yet approved
    python -m terminal_spider.access approve <email>      # paid: invite and make a member
    python -m terminal_spider.access decline <email>      # not let in

`approve` invites the account (Supabase sends the invitation e-mail; the link
opens /reset-password to set a password), or, for an account that already
exists, keeps it. Either way it sets app_metadata.access = "member" (what the
dashboard and public.is_member() check) and plan "standard", copies the name,
role, company and WhatsApp from the request into the account, and marks the
request approved. It prints no keys or tokens.
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime, timezone

SITE = os.environ.get("BASELINE_SITE_URL", "https://sequence-labs-psi.vercel.app").rstrip("/")


def _requests(db, email: str | None = None, open_only: bool = True) -> list[dict]:
    q = db.table("access_requests").select("*").order("created_at", desc=True)
    if email:
        q = q.ilike("email", email)
    if open_only:
        q = q.in_("status", ["new", "emailed", "paid"])
    return q.execute().data or []


def _find_user(db, email: str):
    page = 1
    while True:
        users = db.auth.admin.list_users(page=page, per_page=200)
        for u in users:
            if (u.email or "").lower() == email.lower():
                return u
        if len(users) < 200:
            return None
        page += 1


def cmd_list(db) -> int:
    rows = _requests(db)
    if not rows:
        print("No open requests.")
        return 0
    for r in rows:
        print(f"{r['created_at'][:16]}  {r['status']:<8} {r['full_name']:<26} {r['email']:<32} {r['role']:<9} {r.get('company') or '-':<28} {r['billing']:<7} heard: {r['heard_from']}{' (' + r['heard_other'] + ')' if r.get('heard_other') else ''}")
    print(f"{len(rows)} open")
    return 0


def cmd_approve(db, email: str) -> int:
    reqs = _requests(db, email)
    req = reqs[0] if reqs else None
    if not req:
        print(f"No open request for {email}; approving the account anyway." if _find_user(db, email) else f"No request and no account for {email}.")
        if not _find_user(db, email):
            return 1
    meta = {
        "full_name": req["full_name"],
        "role": req["role"],
        "company": req.get("company") or "",
        "whatsapp": req.get("phone") or "",
        "billing_cycle": req["billing"],
        "heard_from": req["heard_from"],
    } if req else {}

    user = _find_user(db, email)
    if user is None:
        res = db.auth.admin.invite_user_by_email(email, {"data": meta, "redirect_to": f"{SITE}/reset-password?welcome=1"})
        user = res.user
        print(f"Invited {email}: Supabase e-mails them a link to set their password.")
    else:
        print(f"{email} already has an account: making it a member.")
    app_meta = {**(user.app_metadata or {}), "access": "member", "plan": (user.app_metadata or {}).get("plan") or "standard"}
    attrs = {"app_metadata": app_meta}
    if meta:
        attrs["user_metadata"] = {**(user.user_metadata or {}), **meta}
    db.auth.admin.update_user_by_id(user.id, attrs)
    if req:
        db.table("access_requests").update(
            {"status": "approved", "approved_at": datetime.now(timezone.utc).isoformat(), "user_id": user.id}
        ).eq("id", req["id"]).execute()
    print(f"{email} is a member (Standard).")
    return 0


def cmd_decline(db, email: str) -> int:
    reqs = _requests(db, email)
    if not reqs:
        print(f"No open request for {email}.")
        return 1
    db.table("access_requests").update({"status": "declined"}).eq("id", reqs[0]["id"]).execute()
    print(f"Declined the request from {email}.")
    return 0


def main() -> int:
    from .__main__ import make_client

    ap = argparse.ArgumentParser(prog="terminal_spider.access")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="open access requests")
    for name in ("approve", "decline"):
        p = sub.add_parser(name)
        p.add_argument("email")
    args = ap.parse_args()
    db = make_client()
    if args.cmd == "list":
        return cmd_list(db)
    if args.cmd == "approve":
        return cmd_approve(db, args.email.strip())
    return cmd_decline(db, args.email.strip())


if __name__ == "__main__":
    sys.exit(main())
