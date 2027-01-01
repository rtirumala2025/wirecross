import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WordPractice } from "@/components/words/WordPractice";
import { COURSES, findCourse } from "@/lib/courses/catalog";
import { loadWords } from "@/lib/path/words";

export const instant = false;

export const generateStaticParams = () => COURSES.map(({ slug }) => ({ set: slug }));

export async function generateMetadata({ params }: PageProps<"/words/[set]">): Promise<Metadata> {
  const course = findCourse((await params).set);
  return course
    ? { title: `Words: ${course.title} · WireCross`, description: `Flashcards for ${course.title}.`, alternates: { canonical: `/words/${course.slug}` } }
    : { title: "Words not found · WireCross", robots: { index: false } };
}

export default async function WordSetPage({ params }: PageProps<"/words/[set]">) {
  const course = findCourse((await params).set);
  if (!course) notFound();
  return <WordPractice key={course.slug} set={course.slug} title={course.title} words={await loadWords(course.slug)} />;
}
