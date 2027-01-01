import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectWorkspace } from "@/components/project/ProjectWorkspace";
import { findProject, PROJECTS } from "@/lib/projects/catalog";

export const instant = false;

export const generateStaticParams = () => PROJECTS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: PageProps<"/project/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = findProject(slug);
  return project
    ? { title: `${project.title} · WireCross`, description: project.summary, alternates: { canonical: `/project/${slug}` } }
    : { title: "Project not found · WireCross", robots: { index: false } };
}

export default async function ProjectPage({ params }: PageProps<"/project/[slug]">) {
  const project = findProject((await params).slug);
  if (!project) notFound();
  return <ProjectWorkspace summary={project} />;
}
