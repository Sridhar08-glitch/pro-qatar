import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Payments } from "@/features/personal/Payments";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("payments") };
}

export default function Page() {
  return <Payments />;
}
