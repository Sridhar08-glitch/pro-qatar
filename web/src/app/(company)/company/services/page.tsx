import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ServicesPage } from "@/features/company/people/ServicesPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("services") };
}

export default function Page() {
  return <ServicesPage />;
}
