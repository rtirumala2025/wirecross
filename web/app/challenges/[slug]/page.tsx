import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChallengePlay } from "@/components/challenge/ChallengePlay";
import { PUBLISHED } from "@/lib/challenges/published";

export const instant = false;

export const generateStaticParams = () => Object.keys(PUBLISHED).map((slug) => ({ slug }));

const find = (slug: string) => (Object.hasOwn(PUBLISHED, slug) ? PUBLISHED[slug] : null);

export async function generateMetadata({ params }: PageProps<"/challenges/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const challenge = find(slug);
  return challenge
    ? { title: `${challenge.title} · WireCross`, description: challenge.about.split("\n")[0], alternates: { canonical: `/challenges/${slug}` } }
    : { title: "Challenge not found · WireCross", robots: { index: false } };
}

export default async function ChallengePage({ params }: PageProps<"/challenges/[slug]">) {
  const { slug } = await params;
  const challenge = find(slug);
  if (!challenge) notFound();
  // The rest of the list, starting after this one.
  const all = Object.entries(PUBLISHED).map(([other, { title }]) => ({ slug: other, title }));
  const at = all.findIndex((entry) => entry.slug === slug);
  return <ChallengePlay key={slug} challenge={challenge} slug={slug} others={[...all.slice(at + 1), ...all.slice(0, at)]} />;
}
