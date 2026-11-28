import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/features/auth/PasswordForms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.auth"))("forgotPassword") };
}
export default function Page() {
  return <ForgotPasswordForm />;
}
