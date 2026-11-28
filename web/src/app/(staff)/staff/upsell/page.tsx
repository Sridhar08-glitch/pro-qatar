import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Upsell } from "@/features/staff/Manage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("upsell") };
}
export default function Page() {
  return <Upsell />;
}
