import { redirect } from "next/navigation";

/** Sign-up became "Request access" (29 November 2026); old links still land on the form. */
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ billing?: string }> }) {
  const { billing } = await searchParams;
  redirect(billing === "yearly" ? "/request-access?billing=yearly" : "/request-access");
}
