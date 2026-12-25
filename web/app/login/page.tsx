import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginPanel } from "@/app/login/LoginPanel";

export const metadata: Metadata = {
  title: "Sign in · WireCross",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4 text-fg">
      <Suspense fallback={<p className="text-[13px] text-muted">Loading…</p>}>
        <LoginPanel />
      </Suspense>
    </main>
  );
}
