import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StaffRequestView } from "@/features/staff/RequestDetail";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("requestDetail") };
}
export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <StaffRequestView reference={ref} />;
}
