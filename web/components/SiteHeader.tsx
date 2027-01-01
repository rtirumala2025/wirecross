import Link from "next/link";
import { Cpu } from "lucide-react";
import { AccountControl } from "@/components/AccountControl";
import { SiteNav } from "@/components/SiteNav";
import { ThemeToggle } from "@/components/ThemeToggle";

/** `narrow` lines the header up with a single-column page. */
export function SiteHeader({ narrow = false }: { narrow?: boolean }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-panel">
      <div className={`mx-auto flex h-14 items-center justify-between gap-3 px-4 ${narrow ? "max-w-xl" : "max-w-4xl"}`}>
        <Link href="/" aria-label="WireCross home" className="flex items-center gap-2 rounded-md">
          <Cpu className="size-5 shrink-0 text-copper" aria-hidden />
          <span className="text-[15px] font-semibold tracking-tight">WireCross</span>
        </Link>
        <SiteNav className="hidden self-stretch sm:flex" />
        <div className="flex min-w-0 items-center gap-2">
          <AccountControl />
          <ThemeToggle />
        </div>
      </div>
      <SiteNav className="flex justify-around border-t border-line px-2 sm:hidden" />
    </header>
  );
}
