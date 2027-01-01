import type { Metadata } from "next";
import { Maker } from "@/components/challenge/Maker";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Make a challenge · WireCross",
  description: "Write a hardware security puzzle, test it, and share it with a link.",
  alternates: { canonical: "/challenges/make" },
};

export default function MakePage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Make a challenge</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">Invent a device with one weakness, and let others find it.</p>
        <Maker />
      </main>
    </div>
  );
}
