import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UpdatesList } from "@/features/staff/Updates";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("updates") };
}
export default function Page() {
  return <UpdatesList />;
}
