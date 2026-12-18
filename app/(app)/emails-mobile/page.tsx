import type { Metadata } from "next";
import { ContactsView } from "@/components/contacts/contacts-view";

export const metadata: Metadata = { title: "Emails & mobile" };

export default async function EmailsMobilePage(props: PageProps<"/emails-mobile">) {
  const { id, new: isNew } = await props.searchParams;
  return <ContactsView initialId={typeof id === "string" ? id : undefined} startAdding={isNew === "1"} />;
}
