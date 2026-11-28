import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Overview } from "@/features/company/core/Overview";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("overview") };
}

export default function Page() {
  return <Overview />;
}
