import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabEngine } from "@/components/lab/LabEngine";
import { LAB_SLUGS } from "@/lib/curriculum/catalog";
import { loadLab } from "@/lib/curriculum/load-lab";

// Every slug is prerendered; an unknown one should answer 404 outright, not stream a shell first.
export const instant = false;

export function generateStaticParams() {
  return LAB_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/lab/[slug]">): Promise<Metadata> {
  const lab = await loadLab((await params).slug);
  if (!lab) return { title: "Lab not found · WireCross" };
  return {
    title: `${lab.title} · WireCross`,
    description: lab.brief.context,
    alternates: { canonical: `/lab/${lab.slug}` },
  };
}

export default async function LabPage({ params }: PageProps<"/lab/[slug]">) {
  const lab = await loadLab((await params).slug);
  if (!lab) notFound();
  return <LabEngine lab={lab} />;
}
