import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RenewalsPage } from "@/features/company/money/RenewalsPage";



export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("renewals") };
}

export default function Page() {
  return (

      <RenewalsPage />

  );
}
