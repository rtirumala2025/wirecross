import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { CourseProgress } from "@/components/course/CourseProgress";
import { COURSES } from "@/lib/courses/catalog";

export const metadata: Metadata = {
  title: "Courses · WireCross",
  description: "Free, short courses on how hardware works, how it gets hacked and how to fix it. Start from zero.",
  alternates: { canonical: "/courses" },
};

export default function CoursesPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Courses</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">Short chapters to read at your own pace. All open, no sign-in.</p>
        <Link href="/words" className="mt-5 flex min-h-11 items-center gap-3 rounded-lg border border-line-hover bg-panel px-4 py-2.5 hover:bg-elevated">
          <Layers className="size-4 text-copper" aria-hidden />
          <span className="flex-1 text-[13px] font-medium">Learn the words with cards and a matching game</span>
          <ArrowRight className="size-4 text-muted" aria-hidden />
        </Link>
        <ol className="mt-6 border-t border-line-hover">
          {COURSES.map((course) => (
            <li key={course.slug} className="border-b border-line">
              <Link href={`/courses/${course.slug}`} className="flex items-start gap-3 px-2 py-4 hover:bg-panel">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-5 font-semibold">{course.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-muted">{course.description}</span>
                </span>
                <CourseProgress chapters={course.chapters.map(({ slug }) => slug)} />
              </Link>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
