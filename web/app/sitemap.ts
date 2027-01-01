import type { MetadataRoute } from "next";
import { LAB_SLUGS } from "@/lib/curriculum/catalog";
import { COURSES } from "@/lib/courses/catalog";
import { PROJECTS } from "@/lib/projects/catalog";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/path",
    "/learn",
    "/courses",
    "/build",
    "/onboarding",
    "/privacy",
    ...LAB_SLUGS.map((slug) => `/lab/${slug}`),
    ...PROJECTS.map(({ slug }) => `/project/${slug}`),
    ...COURSES.flatMap(({ slug, chapters }) => [`/courses/${slug}`, ...chapters.map((chapter) => `/courses/${slug}/${chapter.slug}`)]),
  ];
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` }));
}
