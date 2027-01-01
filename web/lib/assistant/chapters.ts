/** Course chapters and glossary terms, in the shape the search wants. */
import { COURSES, loadChapter } from "@/lib/courses/catalog";
import type { Answer } from "./search";

/** `about` is matched but not shown. */
type Source = Answer & { about: string };

export async function chapterAnswers(): Promise<Source[]> {
  const found = await Promise.all(
    COURSES.flatMap((course) =>
      course.chapters.map(async ({ slug }): Promise<Source[]> => {
        const chapter = await loadChapter(course.slug, slug);
        if (!chapter) return [];
        const href = `/courses/${course.slug}/${slug}`;
        const texts = chapter.blocks.flatMap((block) => (block.k === "p" ? [block.text] : []));
        const terms = chapter.blocks.flatMap((block) => (block.k === "terms" ? block.terms : []));
        return [
          { id: href, title: chapter.title, body: texts[0] ?? "", href, about: terms.map(({ term }) => term).join(" ") },
          ...terms.map(({ term, meaning }) => ({ id: `${href}#${term}`, title: term, body: meaning, href, about: "" })),
        ];
      }),
    ),
  );
  const seen = new Set<string>();
  return found.flat().filter(({ title }) => !seen.has(title) && seen.add(title));
}
