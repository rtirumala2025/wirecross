import type { MetadataRoute } from "next";
import { LAB_SLUGS } from "@/lib/curriculum/seed-labs";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/learn", "/onboarding", "/privacy", ...LAB_SLUGS.map((slug) => `/lab/${slug}`)];
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` }));
}
