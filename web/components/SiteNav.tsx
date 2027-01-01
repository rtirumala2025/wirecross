"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/path", label: "Path" },
  { href: "/learn", label: "Labs" },
  { href: "/courses", label: "Courses", also: "/words" },
  { href: "/challenges", label: "Challenges" },
  { href: "/build", label: "Build" },
];

/** The app's sections. Sits in the header, and in a row below it on phones. */
export function SiteNav({ className }: { className: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className={className}>
      {LINKS.map(({ href, label, also }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`) || (also !== undefined && pathname.startsWith(also));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center border-b-2 px-2 sm:px-2.5 text-[13px] font-medium whitespace-nowrap ${
              active ? "border-copper text-fg" : "border-transparent text-muted hover:text-fg"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
