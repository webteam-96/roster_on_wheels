import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/site";

// Test hosts (test.* / *.test.*) and SITE_NOINDEX=1 builds ask crawlers to stay out; production allows all.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = ((await headers()).get("host") ?? "").toLowerCase();
  const nonProduction = process.env.SITE_NOINDEX === "1" || host.startsWith("test.") || host.includes(".test.");
  if (nonProduction) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
