import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmployeeDetailPage } from "@/features/company/people/EmployeeDetailPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("employeeDetail") };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmployeeDetailPage id={id} />;
}
