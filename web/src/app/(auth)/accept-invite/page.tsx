import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AcceptInviteForm } from "@/features/auth/InviteAndLink";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.auth"))("acceptInvite") };
}
export default function Page() {
  return (
    <Suspense>
      <AcceptInviteForm />
    </Suspense>
  );
}
