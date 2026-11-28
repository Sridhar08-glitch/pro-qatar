import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DocumentsReview } from "@/features/staff/DocReview";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("documentsReview") };
}
export default function Page() {
  return <DocumentsReview />;
}
