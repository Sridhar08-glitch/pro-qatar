import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuditLog } from "@/features/staff/Manage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("audit") };
}
export default function Page() {
  return <AuditLog />;
}
