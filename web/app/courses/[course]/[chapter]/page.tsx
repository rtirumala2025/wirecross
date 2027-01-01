import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { Blocks } from "@/components/course/Blocks";
import { FinishChapter } from "@/components/course/FinishChapter";
import { COURSES, findCourse, loadChapter } from "@/lib/courses/catalog";

export const instant = false;

type Props = PageProps<"/courses/[course]/[chapter]">;

export const generateStaticParams = () =>
  COURSES.flatMap(({ slug, chapters }) => chapters.map((chapter) => ({ course: slug, chapter: chapter.slug })));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, chapter: slug } = await params;
  const chapter = await loadChapter(course, slug);
  if (!chapter) return { title: "Chapter not found · WireCross", robots: { index: false } };
  const first = chapter.blocks.find((block) => block.k === "p");
  return {
    title: `${chapter.title} · WireCross`,
    description: first?.k === "p" ? first.text.replaceAll("`", "").slice(0, 155) : undefined,
    alternates: { canonical: `/courses/${course}/${slug}` },
  };
}

export default async function ChapterPage({ params }: Props) {
  const { course: courseSlug, chapter: slug } = await params;
  const course = findCourse(courseSlug);
  const chapter = await loadChapter(courseSlug, slug);
  if (!course || !chapter) notFound();
  const index = course.chapters.findIndex((item) => item.slug === slug);

  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6 pb-16">
        <Link href={`/courses/${courseSlug}`} className="inline-flex min-h-8 items-center gap-1.5 text-[13px] text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          {course.title}
        </Link>
        <h1 className="mt-2 text-[28px] leading-9 font-semibold tracking-tight">{chapter.title}</h1>
        <p className="mt-1 text-[13px] text-muted tabular-nums">
          Chapter {index + 1} of {course.chapters.length} · {chapter.minutes} min
        </p>
        <Blocks blocks={chapter.blocks} />
        <FinishChapter chapter={slug} course={courseSlug} next={course.chapters[index + 1]} lab={chapter.lab} />
      </main>
    </div>
  );
}
