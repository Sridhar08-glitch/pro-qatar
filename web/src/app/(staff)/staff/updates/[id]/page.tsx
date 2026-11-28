import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UpdateDetail } from "@/features/staff/Updates";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("updateDetail") };
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UpdateDetail id={id} />;
}
