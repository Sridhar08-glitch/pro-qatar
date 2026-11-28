import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Partners } from "@/features/staff/Manage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("partners") };
}
export default function Page() {
  return <Partners />;
}
