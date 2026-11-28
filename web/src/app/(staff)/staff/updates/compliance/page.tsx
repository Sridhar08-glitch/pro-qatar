import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UpdatesCompliance } from "@/features/staff/Updates";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("updatesCompliance") };
}
export default function Page() {
  return <UpdatesCompliance />;
}
