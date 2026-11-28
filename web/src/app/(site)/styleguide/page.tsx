import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StyleGuide } from "@/features/styleguide/StyleGuide";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("styleguide"))("title"), robots: { index: false } };
}
export default function Page() {
  return <StyleGuide />;
}
