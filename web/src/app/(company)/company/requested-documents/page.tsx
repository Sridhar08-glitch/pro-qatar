import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RequestedDocsPage } from "@/features/company/inbox/RequestedDocs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("requestedDocuments") };
}

export default function Page() {
  return <RequestedDocsPage />;
}
