import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Companies } from "@/features/staff/Companies";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("companies") };
}
export default function Page() {
  return <Companies />;
}
