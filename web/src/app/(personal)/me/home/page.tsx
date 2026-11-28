import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Home } from "@/features/personal/Home";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("home") };
}

export default function Page() {
  return <Home />;
}
