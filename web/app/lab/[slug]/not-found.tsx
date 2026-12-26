import type { Metadata } from "next";
import Link from "next/link";
import { RestoreTheme } from "@/components/RestoreTheme";
import { SiteHeader } from "@/components/SiteHeader";
import { CATALOG } from "@/lib/curriculum/catalog";

export const metadata: Metadata = { title: "Lab not found · WireCross" };

export default function LabNotFound() {
  const starts = CATALOG.filter((lab) => lab.order === 1).slice(0, 4);
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-fg">
      <RestoreTheme />
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-sm flex-1 px-4 py-12">
        <p className="font-mono text-xs text-copper tabular-nums">ERR 404 · NO SUCH LAB</p>
        <h1 className="mt-2 text-[22px] font-semibold tracking-tight">No lab by that name</h1>
        <p className="mt-2 text-[15px] leading-[22px] text-muted">
          The link may be old or mistyped. Search all {CATALOG.length} labs on the skill map, or start here.
        </p>
        <ul className="mt-6 border-t border-line-hover">
          {starts.map((lab) => (
            <li key={lab.slug} className="border-b border-line">
              <Link href={`/lab/${lab.slug}`} className="flex min-h-11 items-center justify-between gap-3 text-[15px] hover:bg-panel">
                {lab.title}
                <span className="font-mono text-xs text-muted">{lab.tags.join(" ")}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/learn"
          className="mt-6 flex h-10 items-center justify-center rounded-lg bg-copper text-[13px] font-semibold text-canvas hover:bg-copper-hover"
        >
          Open the Skill Map
        </Link>
      </main>
    </div>
  );
}
