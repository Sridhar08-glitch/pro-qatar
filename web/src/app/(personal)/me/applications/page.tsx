import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApplicationsList } from "@/features/requests/ApplicationsList";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("applications") };
}
export default function Page() {
  return <ApplicationsList />;
}
