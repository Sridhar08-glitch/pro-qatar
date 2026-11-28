import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmployeesPage } from "@/features/company/people/EmployeesPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("employees") };
}

export default function Page() {
  return <EmployeesPage />;
}
