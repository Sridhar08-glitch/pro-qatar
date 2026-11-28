import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WorkQueuePage } from "@/features/staff/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("workQueue") };
}
export default function Page() {
  return <WorkQueuePage />;
}
