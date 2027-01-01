import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { PrintButton } from "@/components/path/PrintButton";
import { labsInUnit } from "@/lib/curriculum/catalog";
import { UNITS } from "@/lib/curriculum/units";
import { loadDrill } from "@/lib/path/load-drills";

type Props = PageProps<"/path/sheet/[unit]">;

const findUnit = (slug: string) => UNITS.find((unit) => unit.slug === slug);

export const generateStaticParams = () => UNITS.map(({ slug }) => ({ unit: slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const unit = findUnit((await params).unit);
  if (!unit) return { title: "Unit not found · WireCross", robots: { index: false } };
  return {
    title: `${unit.title}: summary · WireCross`,
    description: unit.description,
    alternates: { canonical: `/path/sheet/${unit.slug}` },
  };
}

export default async function SheetPage({ params }: Props) {
  const unit = findUnit((await params).unit);
  if (!unit) notFound();
  const labs = await Promise.all(labsInUnit(unit.id).map(async ({ slug, title }) => ({ slug, title, primer: (await loadDrill(slug))?.primer })));

  return (
    <div className="min-h-dvh">
      <div className="print:hidden">
        <SiteHeader narrow />
      </div>
      <main className="mx-auto max-w-xl px-4 py-6 pb-16">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <Link href="/path" className="inline-flex min-h-8 items-center gap-1.5 text-[13px] text-muted hover:text-fg">
            <ArrowLeft className="size-4" aria-hidden />
            Path
          </Link>
          <PrintButton />
        </div>
        <h1 className="mt-2 text-[22px] font-semibold tracking-tight">{unit.title}</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">
          Unit {unit.order} on one page: what to remember from each topic.
        </p>
        <dl className="mt-5 border-t border-line-hover">
          {labs.map(
            ({ slug, title, primer }) =>
              primer && (
                <div key={slug} className="break-inside-avoid border-b border-line py-3">
                  <dt className="text-[15px] leading-5 font-semibold">{title}</dt>
                  <dd className="mt-1 text-[15px] leading-[22px]">{primer.remember}</dd>
                </div>
              ),
          )}
        </dl>
      </main>
    </div>
  );
}
