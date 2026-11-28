import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Integrations } from "@/features/staff/Integrations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("settingsIntegrations") };
}
export default function Page() {
  return <Integrations />;
}
