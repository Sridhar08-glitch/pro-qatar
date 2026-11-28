import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Profile } from "@/features/personal/Profile";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.personal"))("profile") };
}

export default function Page() {
  return <Profile />;
}
