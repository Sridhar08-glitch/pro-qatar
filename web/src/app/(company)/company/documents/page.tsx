import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DocumentsPage } from "@/features/company/money/DocumentsPage";
import { RequirePerm } from "@/features/company/Guard";


export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("documents") };
}

export default function Page() {
  return (
    <RequirePerm any={["documents.view"]}>
      <DocumentsPage />
    </RequirePerm>
  );
}
