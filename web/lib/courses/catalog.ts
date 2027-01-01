import { labsInUnit } from "@/lib/curriculum/catalog";
import { UNITS } from "@/lib/curriculum/units";
import { BASICS } from "./basics";
import type { Chapter, CourseSummary, LabChapter } from "./types";

const BASICS_SLUG = "hardware-basics";
const LAB_CHAPTER_MINUTES = 4;

export const COURSES: CourseSummary[] = [
  {
    slug: BASICS_SLUG,
    title: "Hardware from zero",
    description: "Pins, bytes, serial and memory, for someone who has never touched a board.",
    chapters: BASICS.map(({ slug, title, minutes }) => ({ slug, title, minutes })),
  },
  ...UNITS.map((unit) => ({
    slug: unit.slug,
    title: unit.title,
    description: unit.description,
    chapters: labsInUnit(unit.id).map((lab) => ({ slug: lab.slug, title: lab.title, minutes: LAB_CHAPTER_MINUTES })),
  })),
];

export const findCourse = (slug: string) => COURSES.find((course) => course.slug === slug);

const TEXTS: Record<string, () => Promise<{ chapters: Record<string, LabChapter> }>> = {
  u1: () => import("./units/unit-01"),
  u2: () => import("./units/unit-02"),
  u3: () => import("./units/unit-03"),
  u4: () => import("./units/unit-04"),
  u5: () => import("./units/unit-05"),
  u6: () => import("./units/unit-06"),
  u7: () => import("./units/unit-07"),
  u8: () => import("./units/unit-08"),
};

export async function loadChapter(courseSlug: string, slug: string): Promise<Chapter | undefined> {
  if (courseSlug === BASICS_SLUG) return BASICS.find((chapter) => chapter.slug === slug);
  const unit = UNITS.find((item) => item.slug === courseSlug);
  const lab = unit && labsInUnit(unit.id).find((item) => item.slug === slug);
  if (!lab) return undefined;
  const { loadDrill } = await import("@/lib/path/load-drills");
  const [text, drill] = await Promise.all([TEXTS[unit.id]().then(({ chapters }) => chapters[slug]), loadDrill(slug)]);
  return {
    slug,
    title: lab.title,
    minutes: LAB_CHAPTER_MINUTES,
    lab: slug,
    blocks: [
      { k: "p", text: drill!.primer.idea },
      { k: "h", text: "How it works" },
      ...text.how.map((p) => ({ k: "p" as const, text: p })),
      { k: "h", text: "What an attacker does" },
      ...text.attack.map((p) => ({ k: "p" as const, text: p })),
      { k: "code", ...text.sample },
      { k: "h", text: "What fixes it" },
      { k: "list", items: text.fix },
      { k: "myth", ...text.myth },
      { k: "terms", terms: text.terms },
      { k: "remember", text: drill!.primer.remember },
    ],
  };
}
