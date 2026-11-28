import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FeeLedger } from "@/features/staff/FeeLedger";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("feeLedger") };
}
export default function Page() {
  return <FeeLedger />;
}
