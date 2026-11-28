import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { NewRequest } from "@/features/company/core/NewRequest";
import { RequirePerm } from "@/features/company/Guard";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("requestsNew") };
}

export default function Page() {
  return (
    <RequirePerm any={["requests.create"]}>
      <Suspense fallback={null}>
        <NewRequest />
      </Suspense>
    </RequirePerm>
  );
}
