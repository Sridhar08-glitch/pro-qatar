import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ResetPasswordForm } from "@/features/auth/PasswordForms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.auth"))("resetPassword") };
}
export default function Page() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
