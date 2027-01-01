"use client";

import Link from "next/link";
import { ChevronDown, UserRound } from "lucide-react";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { useAuth } from "@/lib/auth/useAuth";

const accountsAvailable = getCognitoConfig() !== null;
const MENU_ID = "account-menu";
const ITEM = "flex h-10 w-full items-center rounded-md px-3 text-left text-[13px] hover:bg-panel";
const MENU_LINKS = [
  { href: "/account", label: "Account" },
  { href: "/path", label: "Your path" },
  { href: "/learn", label: "Skill map" },
  { href: "/privacy", label: "Privacy" },
];

const closeMenu = () => document.getElementById(MENU_ID)?.hidePopover();

/** Guests see a quiet "Sign in" link. Signed-in users get a menu under their handle. */
export function AccountControl() {
  const { state, signOut } = useAuth();

  if (!accountsAvailable || state.status === "loading") return null;

  if (state.status === "signed-out") {
    return (
      <Link
        href="/login"
        className="flex h-9 items-center rounded-md px-2.5 text-[13px] whitespace-nowrap text-muted hover:text-fg"
      >
        {state.expired ? "Sign in again" : "Sign in"}
      </Link>
    );
  }

  const { handle } = state.session;
  return (
    <>
      <button
        type="button"
        popoverTarget={MENU_ID}
        aria-label={`Account menu for ${handle}`}
        className="flex h-9 min-w-0 items-center gap-1.5 rounded-md border border-line-hover px-2.5 text-[13px] text-muted hover:border-muted hover:text-fg"
      >
        <UserRound className="size-4 shrink-0" aria-hidden />
        <span className="hidden max-w-[9rem] truncate sm:block">{handle}</span>
        <ChevronDown className="size-3.5 shrink-0" aria-hidden />
      </button>
      <div
        id={MENU_ID}
        popover="auto"
        className="fixed inset-auto top-14 right-3 m-0 w-52 rounded-lg border border-line-hover bg-elevated p-1 text-fg"
      >
        <p className="truncate border-b border-line px-3 py-2 text-xs text-muted">{handle}</p>
        {MENU_LINKS.map((link) => (
          <Link key={link.href} href={link.href} onClick={closeMenu} className={ITEM}>
            {link.label}
          </Link>
        ))}
        <button type="button" onClick={signOut} className={ITEM}>
          Sign out
        </button>
      </div>
    </>
  );
}
