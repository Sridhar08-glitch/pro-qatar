import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Family } from "@/features/personal/Family";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("family") };
}

export default function Page() {
  return <Family />;
}
