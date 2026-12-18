import type { Metadata } from "next";
import { CreditCardsView } from "@/components/credit-cards/credit-cards-view";

export const metadata: Metadata = { title: "Credit cards" };

export default async function CreditCardsPage({ searchParams }: PageProps<"/credit-cards">) {
  const { id, new: isNew } = await searchParams;
  return <CreditCardsView initialId={typeof id === "string" ? id : undefined} startAdding={isNew === "1"} />;
}
