import { Suspense } from "react";
import { Accounting } from "@/components/accounting";

async function Content({ params, searchParams }: { params: Promise<{ accountId: string }>; searchParams: Promise<{ month?: string }> }) {
  const { accountId } = await params;
  const { month } = await searchParams;
  return <Accounting scope="accounts" id={accountId} initialMonth={month} />;
}

export default function Page(props: Parameters<typeof Content>[0]) {
 return <Suspense fallback={<p role="status">Loading accounting?</p>}><Content {...props} /></Suspense>;
}
