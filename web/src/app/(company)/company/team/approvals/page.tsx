import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApprovalsPage } from "@/features/company/inbox/TeamPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.company"))("teamApprovals") };
}

export default function Page() {
  return <ApprovalsPage />;
}
