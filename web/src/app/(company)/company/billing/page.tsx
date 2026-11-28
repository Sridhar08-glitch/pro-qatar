import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BillingPage } from "@/features/company/money/BillingPage";
import { RequirePerm } from "@/features/company/Guard";


export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("billing") };
}

export default function Page() {
  return (
    <RequirePerm any={["billing.view"]}>
      <BillingPage />
    </RequirePerm>
  );
}
