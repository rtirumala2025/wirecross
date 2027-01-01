import type { Metadata } from "next";
import { DailyPlay } from "@/components/challenge/DailyPlay";

export const metadata: Metadata = {
  title: "Today’s lock · WireCross",
  description: "One small hardware lock to break every day, the same for everyone. It takes about three minutes.",
  alternates: { canonical: "/challenges/daily" },
};

export default function DailyPage() {
  return <DailyPlay />;
}
