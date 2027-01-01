import type { Metadata } from "next";
import { SharedChallenge } from "@/components/challenge/SharedChallenge";

export const metadata: Metadata = { title: "Shared challenge · WireCross", robots: { index: false } };

export default function PlayPage() {
  return <SharedChallenge />;
}
