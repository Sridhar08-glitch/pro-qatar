import { redirect } from "next/navigation";

/** Referral links look like /p/<code> (the backend's partner `referral_link`): send the visitor to the partner page with the code. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  redirect(`/partners?ref=${encodeURIComponent(code.slice(0, 40))}`);
}
