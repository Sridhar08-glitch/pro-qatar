import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Documents } from "@/features/personal/Documents";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("documents") };
}

export default function Page() {
  return <Documents />;
}
