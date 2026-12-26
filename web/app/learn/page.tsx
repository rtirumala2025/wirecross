import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { PcbSkillMap } from "@/components/learn/PcbSkillMap";

export const metadata: Metadata = {
  title: "Skill map · WireCross",
  description: "Hardware and IoT security labs, from serial snooping to fleets of cloud-connected devices.",
  alternates: { canonical: "/learn" },
};

export default function LearnPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="mb-4 text-[22px] font-semibold tracking-tight">Skill map</h1>
        <PcbSkillMap />
      </main>
    </div>
  );
}
