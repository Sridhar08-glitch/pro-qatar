import type { Metadata } from "next";
import { ContactSection } from "@/features/site/ContactSection";
import { TOPICS, type Topic } from "@/features/site/topics";
import { pageMetadata } from "@/features/site/meta";
import { loadBusiness } from "@/features/site/server";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("contact", "/contact");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).topic;
  const v = Array.isArray(raw) ? raw[0] : raw;
  const topic = (TOPICS as readonly string[]).includes(v ?? "") ? (v as Topic) : undefined;
  const business = await loadBusiness();
  return (
    <section className="sec" id="contact">
      <ContactSection initialBusiness={business} topic={topic} standalone />
    </section>
  );
}
