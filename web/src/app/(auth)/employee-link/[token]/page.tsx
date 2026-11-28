import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmployeeLinkView } from "@/features/auth/InviteAndLink";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.auth"))("employeeLink"), robots: { index: false } };
}
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <EmployeeLinkView token={token} />;
}
