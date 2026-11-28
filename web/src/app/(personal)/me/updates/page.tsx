import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Updates } from "@/features/personal/Updates";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("updates") };
}

export default function Page() {
  return <Updates />;
}
