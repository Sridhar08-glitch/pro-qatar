import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApplyFlow } from "@/features/personal/ApplyFlow";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("apply") };
}
export default function Page() {
  return (
    <Suspense>
      <ApplyFlow />
    </Suspense>
  );
}
