import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginPanel } from "@/app/login/LoginPanel";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Sign in · WireCross",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="flex justify-center px-4 pt-10 pb-8 sm:pt-16">
        <Suspense fallback={<p className="text-[13px] text-muted">Loading…</p>}>
          <LoginPanel />
        </Suspense>
      </main>
    </div>
  );
}
