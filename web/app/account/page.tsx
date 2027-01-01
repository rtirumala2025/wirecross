import type { Metadata } from "next";
import Link from "next/link";
import { AccountPanel } from "@/components/account/AccountPanel";
import { Backup } from "@/components/account/Backup";
import { Record } from "@/components/account/Record";
import { Reminder } from "@/components/account/Reminder";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Account · WireCross",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="mb-4 text-[22px] font-semibold tracking-tight">Account</h1>
        <AccountPanel />
        <Record />
        <Reminder />
        <Backup />
        <p className="mt-4 text-center text-[13px]">
          <Link href="/privacy" className="inline-flex h-10 items-center text-muted underline hover:text-fg">
            Privacy
          </Link>
        </p>
      </main>
    </div>
  );
}
