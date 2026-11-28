import type { MetadataRoute } from "next";
import { siteOrigin } from "@/features/site/server";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/company/", "/me/", "/staff/", "/api/", "/login", "/register/", "/reset-password", "/accept-invite", "/employee-link/"] }],
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
