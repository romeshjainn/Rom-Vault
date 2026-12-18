import type { Metadata } from "next";
import { DebitCardsView } from "@/components/debit-cards/debit-cards-view";

export const metadata: Metadata = { title: "Debit cards" };

export default async function DebitCardsPage({ searchParams }: PageProps<"/debit-cards">) {
  const { id, new: isNew, account } = await searchParams;
  return (
    <DebitCardsView
      initialId={typeof id === "string" ? id : undefined}
      startAdding={isNew === "1"}
      accountId={typeof account === "string" ? account : undefined}
    />
  );
}
