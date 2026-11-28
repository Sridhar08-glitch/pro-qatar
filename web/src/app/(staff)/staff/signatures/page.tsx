import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignaturesList } from "@/features/staff/Signatures";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("signatures") };
}
export default function Page() {
  return <SignaturesList />;
}
