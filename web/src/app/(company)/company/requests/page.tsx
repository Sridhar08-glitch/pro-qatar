import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RequestsList } from "@/features/company/core/RequestsList";
import { RequirePerm } from "@/features/company/Guard";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("requests") };
}

export default function Page() {
  return (
    <RequirePerm any={["requests.view"]}>
      <RequestsList />
    </RequirePerm>
  );
}
