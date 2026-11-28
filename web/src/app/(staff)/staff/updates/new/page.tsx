import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UpdateEditorPage } from "@/features/staff/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("updatesNew") };
}
export default function Page() {
  return <UpdateEditorPage />;
}
