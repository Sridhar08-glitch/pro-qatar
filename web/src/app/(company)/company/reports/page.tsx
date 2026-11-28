import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReportsPage } from "@/features/company/money/ReportsPage";
import { RequirePerm } from "@/features/company/Guard";


export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("reports") };
}

export default function Page() {
  return (
    <RequirePerm any={["reports.view"]}>
      <ReportsPage />
    </RequirePerm>
  );
}
