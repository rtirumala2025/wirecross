import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabEngine } from "@/components/lab/LabEngine";
import { LAB_SLUGS, findLab } from "@/lib/curriculum/seed-labs";

export function generateStaticParams() {
  return LAB_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/lab/[slug]">): Promise<Metadata> {
  const lab = findLab((await params).slug);
  if (!lab) return { title: "Lab not found · WireCross" };
  return {
    title: `${lab.title} · WireCross`,
    description: lab.brief.context,
    alternates: { canonical: `/lab/${lab.slug}` },
  };
}

export default async function LabPage({ params }: PageProps<"/lab/[slug]">) {
  const { slug } = await params;
  if (!findLab(slug)) notFound();
  return <LabEngine slug={slug} />;
}
