import type { Metadata } from "next";
import { AuthShell, RequestAccessForm } from "@/components/auth/auth-forms";
import { MARKET_TOTAL, marketBrief, scanRows } from "@/lib/scan-data";
import { billingOf } from "@/lib/site";

export const metadata: Metadata = {
  title: "Request access | Baseline",
  description: "Request access to Baseline: Aruba real estate market intelligence for agents, brokers and investors, read by AI every morning.",
  alternates: { canonical: "/request-access" },
};

export default async function RequestAccessPage({ searchParams }: { searchParams: Promise<{ billing?: string }> }) {
  const { billing } = await searchParams;
  return (
    <AuthShell rows={scanRows()} total={MARKET_TOTAL} headline={marketBrief().headline}>
      <RequestAccessForm initialBilling={billingOf(billing)} />
    </AuthShell>
  );
}
