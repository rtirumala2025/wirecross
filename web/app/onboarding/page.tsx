import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export const metadata: Metadata = {
  title: "Get started · WireCross",
  alternates: { canonical: "/onboarding" },
};

export default function OnboardingPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-md px-4 py-8">
        <h1 className="mb-4 text-[22px] font-semibold tracking-tight">Find your starting point</h1>
        <OnboardingWizard />
      </main>
    </div>
  );
}
