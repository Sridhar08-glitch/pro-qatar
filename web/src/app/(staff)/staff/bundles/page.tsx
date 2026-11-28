import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Bundles } from "@/features/staff/Bundles";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("bundles") };
}
export default function Page() {
  return <Bundles />;
}
