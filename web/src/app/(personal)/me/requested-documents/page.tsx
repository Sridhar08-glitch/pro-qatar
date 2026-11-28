import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RequestedDocuments } from "@/features/personal/RequestedDocuments";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("requestedDocuments") };
}

export default function Page() {
  return <RequestedDocuments />;
}
