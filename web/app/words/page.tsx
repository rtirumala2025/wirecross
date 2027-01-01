import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { WordsProgress } from "@/components/words/WordsProgress";
import { COURSES } from "@/lib/courses/catalog";
import { loadWords } from "@/lib/path/words";

export const metadata: Metadata = {
  title: "Words · WireCross",
  description: "Flashcards and a matching game for the vocabulary of hardware security.",
  alternates: { canonical: "/words" },
};

export default async function WordsPage() {
  const sets = await Promise.all(COURSES.map(async ({ slug, title }) => ({ slug, title, ids: (await loadWords(slug)).map(({ id }) => id) })));
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Words</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">Learn what the terms mean. Every word you practice comes back in your review until it sticks.</p>
        <ol className="mt-6 border-t border-line-hover">
          {sets.map(({ slug, title, ids }) => (
            <li key={slug} className="border-b border-line">
              <Link href={`/words/${slug}`} className="flex min-h-12 items-center gap-3 px-2 py-2.5 hover:bg-panel">
                <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium">{title}</span>
                <WordsProgress ids={ids} />
              </Link>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
