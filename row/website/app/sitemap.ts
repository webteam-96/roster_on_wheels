import type { MetadataRoute } from "next";
import { NAV, SITE_URL } from "@/lib/site";

// The public pages: the header nav, the help centre and the legal pages. Help articles come from the API and are
// reached from /help, so they are not listed here.
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [...NAV.map((n) => n.href), "/help", "/privacy-policy", "/terms-of-service", "/refund-policy"];
  return paths.map((p) => ({ url: p === "/" ? SITE_URL : `${SITE_URL}${p}` }));
}
