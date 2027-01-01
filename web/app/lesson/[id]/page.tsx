import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonPlayer } from "@/components/lesson/LessonPlayer";
import { KIND } from "@/components/path/kinds";
import { PATH, findStep } from "@/lib/path/steps";

export const instant = false;

/** The review of whatever is due, always open. */
const PRACTICE = "practice";

export function generateStaticParams() {
  return [PRACTICE, ...PATH.filter((step) => step.href.startsWith("/lesson/")).map((step) => step.id)].map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/lesson/[id]">): Promise<Metadata> {
  const { id } = await params;
  const step = findStep(id);
  const title = step ? `${KIND[step.kind].label}: ${step.title}` : id === PRACTICE ? "Practice" : "Lesson not found";
  return { title: `${title} · WireCross`, robots: { index: false } };
}

export default async function LessonPage({ params }: PageProps<"/lesson/[id]">) {
  const { id } = await params;
  const step = findStep(id);
  if (id !== PRACTICE && (!step || !step.href.startsWith("/lesson/"))) notFound();
  return <LessonPlayer key={id} id={id} />;
}
