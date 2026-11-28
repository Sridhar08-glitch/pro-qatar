import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ExpiryRadar } from "@/features/staff/Radar";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("expiryRadar") };
}
export default function Page() {
  return <ExpiryRadar />;
}
