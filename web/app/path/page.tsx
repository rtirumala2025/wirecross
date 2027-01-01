import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { DailyPath } from "@/components/path/DailyPath";

export const metadata: Metadata = {
  title: "Your path · WireCross",
  description: "Short drills, hands-on labs and spaced reviews for learning hardware security a little every day.",
  alternates: { canonical: "/path" },
};

export default function PathPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="mb-4 text-[22px] font-semibold tracking-tight">Your path</h1>
        <DailyPath />
      </main>
    </div>
  );
}
