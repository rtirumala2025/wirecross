import type { Metadata } from "next";
import { Workshop } from "@/components/workshop/Workshop";

export const metadata: Metadata = {
  title: "Build · WireCross",
  description: "A free simulated Arduino in your browser. Write a sketch, wire up parts, and share it with a link.",
  alternates: { canonical: "/build" },
};

export default function BuildPage() {
  return <Workshop />;
}
