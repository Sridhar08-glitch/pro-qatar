import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RequestDetailPage } from "@/features/company/core/RequestDetailPage";
import { RequirePerm } from "@/features/company/Guard";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("requestDetail") };
}

export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return (
    <RequirePerm any={["requests.view"]}>
      <RequestDetailPage reference={decodeURIComponent(ref)} />
    </RequirePerm>
  );
}
