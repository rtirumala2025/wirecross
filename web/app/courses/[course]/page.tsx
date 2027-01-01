import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Layers } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { ReadMark } from "@/components/course/CourseProgress";
import { COURSES, findCourse } from "@/lib/courses/catalog";

export const instant = false;

export const generateStaticParams = () => COURSES.map(({ slug }) => ({ course: slug }));

export async function generateMetadata({ params }: PageProps<"/courses/[course]">): Promise<Metadata> {
  const course = findCourse((await params).course);
  return course
    ? { title: `${course.title} · WireCross`, description: course.description, alternates: { canonical: `/courses/${course.slug}` } }
    : { title: "Course not found · WireCross", robots: { index: false } };
}

export default async function CoursePage({ params }: PageProps<"/courses/[course]">) {
  const course = findCourse((await params).course);
  if (!course) notFound();
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <Link href="/courses" className="inline-flex min-h-8 items-center gap-1.5 text-[13px] text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          Courses
        </Link>
        <h1 className="mt-2 text-[28px] leading-9 font-semibold tracking-tight">{course.title}</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">{course.description}</p>
        <ol className="mt-6 border-t border-line-hover">
          {course.chapters.map((chapter, index) => (
            <li key={chapter.slug} className="border-b border-line">
              <Link href={`/courses/${course.slug}/${chapter.slug}`} className="flex min-h-12 items-center gap-3 px-2 py-2.5 hover:bg-panel">
                <span className="grid w-6 place-items-center">
                  <ReadMark chapter={chapter.slug} order={index + 1} />
                </span>
                <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium">{chapter.title}</span>
                <span className="text-xs text-muted tabular-nums">{chapter.minutes} min</span>
              </Link>
            </li>
          ))}
        </ol>
        <Link href={`/words/${course.slug}`} className="mt-5 flex h-11 items-center justify-center gap-2 rounded-lg border border-line-hover text-[15px] font-semibold hover:border-muted">
          <Layers className="size-4" aria-hidden />
          Practice the words
        </Link>
      </main>
    </div>
  );
}
