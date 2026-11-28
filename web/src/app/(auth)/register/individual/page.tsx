import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RegisterIndividualForm } from "@/features/auth/RegisterForms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.auth"))("registerIndividual") };
}
export default function Page() {
  return <RegisterIndividualForm />;
}
