import type { Metadata } from "next";
import { BankAccountsView } from "@/components/bank-accounts/bank-accounts-view";

export const metadata: Metadata = { title: "Bank accounts" };

export default async function BankAccountsPage({ searchParams }: PageProps<"/bank-accounts">) {
  const { id, new: isNew } = await searchParams;
  return <BankAccountsView initialId={typeof id === "string" ? id : undefined} startAdding={isNew === "1"} />;
}
