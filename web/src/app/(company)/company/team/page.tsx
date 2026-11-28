import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TeamPage } from "@/features/company/inbox/TeamPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("team") };
}

export default function Page() {
  return <TeamPage />;
}
