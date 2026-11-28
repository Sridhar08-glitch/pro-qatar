import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ServicesAdmin } from "@/features/staff/Services";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.staff"))("services") };
}
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ServicesAdmin />
    </Suspense>
  );
}
