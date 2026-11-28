import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Team } from "@/features/staff/Manage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("team") };
}
export default function Page() {
  return <Team />;
}
