import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BusinessSettings } from "@/features/staff/Business";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("settingsBusiness") };
}
export default function Page() {
  return <BusinessSettings />;
}
