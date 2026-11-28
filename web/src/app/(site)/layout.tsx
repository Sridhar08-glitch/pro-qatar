import type { Metadata } from "next";
import { SiteChrome } from "@/features/site/SiteChrome";
import { siteOrigin } from "@/features/site/server";

export const metadata: Metadata = { metadataBase: new URL(siteOrigin()), robots: { index: true, follow: true } };

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
