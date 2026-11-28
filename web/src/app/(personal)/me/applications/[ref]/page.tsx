import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApplicationDetail } from "@/features/requests/ApplicationDetail";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("applicationDetail") };
}
export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <ApplicationDetail reference={ref} />;
}
