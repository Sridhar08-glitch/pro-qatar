import type { Metadata } from "next";
import { TrackWidget } from "@/features/site/TrackWidget";
import { pageMetadata } from "@/features/site/meta";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata("track", "/track");
}

export default function Page() {
  return (
    <section className="sec" id="track">
      <TrackWidget heading="h1" />
    </section>
  );
}
