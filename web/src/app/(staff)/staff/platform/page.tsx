import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Platform } from "@/features/staff/Platform";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("platform") };
}
export default function Page() {
  return <Platform />;
}
