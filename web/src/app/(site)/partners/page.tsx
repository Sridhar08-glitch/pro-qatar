import type { Metadata } from "next";
import { PartnersSection } from "@/features/site/PartnersSection";
import { pageMetadata } from "@/features/site/meta";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("partners", "/partners");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ref = (await searchParams).ref;
  const code = (Array.isArray(ref) ? ref[0] : ref)?.slice(0, 40);
  return (
    <section className="sec" id="partners">
      <PartnersSection refCode={code && /^[\w-]+$/.test(code) ? code : undefined} standalone />
    </section>
  );
}
