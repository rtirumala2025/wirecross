import { UNITS } from "@/lib/curriculum/units";
import type { MetadataRoute } from "next";
import { LAB_SLUGS } from "@/lib/curriculum/catalog";
import { COURSES } from "@/lib/courses/catalog";
import { PUBLISHED } from "@/lib/challenges/published";
import { PROJECTS } from "@/lib/projects/catalog";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/path",
    "/learn",
    "/courses",
    "/words",
    "/build",
    "/challenges",
    "/challenges/daily",
    "/challenges/make",
    "/onboarding",
    "/privacy",
    ...LAB_SLUGS.map((slug) => `/lab/${slug}`),
    ...PROJECTS.map(({ slug }) => `/project/${slug}`),
    ...Object.keys(PUBLISHED).map((slug) => `/challenges/${slug}`),
    ...COURSES.map(({ slug }) => `/words/${slug}`),
    ...UNITS.map(({ slug }) => `/path/sheet/${slug}`),
    ...COURSES.flatMap(({ slug, chapters }) => [`/courses/${slug}`, ...chapters.map((chapter) => `/courses/${slug}/${chapter.slug}`)]),
  ];
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` }));
}
