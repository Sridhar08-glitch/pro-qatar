import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Company360 } from "@/features/staff/Companies";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("companyDetail") };
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Company360 id={id} />;
}
