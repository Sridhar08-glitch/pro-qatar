import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { UpdatesPage } from "@/features/company/inbox/UpdatesPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("updates") };
}

export default function Page() {
  return (
    <Suspense>
      <UpdatesPage />
    </Suspense>
  );
}
