import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MessagesPage } from "@/features/company/money/MessagesPage";
import { RequirePerm } from "@/features/company/Guard";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("messages") };
}

export default function Page() {
  return (
    <RequirePerm any={["requests.view"]}>
      <Suspense><MessagesPage /></Suspense>
    </RequirePerm>
  );
}
