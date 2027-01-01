import type { Metadata } from "next";
import { StartCta } from "@/components/StartCta";
import Link from "next/link";
import { ArrowRight, Cpu } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BreakThis } from "@/components/landing/BreakThis";
import { AccountLink } from "@/components/account/AccountLink";
import { DeletedNotice } from "@/components/account/DeletedNotice";
import { CATALOG, labsInUnit } from "@/lib/curriculum/catalog";
import { UNITS } from "@/lib/curriculum/units";

const LAB_COUNT = CATALOG.length;
const REPO = "https://github.com/rtirumala2025/wirecross";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const STEPS = [
  { title: "Inspect", body: "Map the topology and see what every wire carries." },
  { title: "Exploit", body: "Sniff, scan or replay against the board and recover the flag." },
  { title: "Patch", body: "Rewrite the firmware or config. Each security property is checked on its own." },
];

const PARTS = [
  {
    name: "Browser Sim",
    stack: "Next.js + React Flow",
    note: "Runs entirely in your browser. No hardware or network needed.",
  },
  {
    name: "Pi Bridge",
    stack: "FastAPI + WebSocket",
    note: "Reads an Arduino serial port on a Raspberry Pi or Mac mini. Written and tested in simulation, not yet connected to the labs.",
  },
  {
    name: "Target hardware",
    stack: "Arduino Uno + Raspberry Pi 3B+",
    note: "Planned. The sketches are written but not yet compiled or flashed to a board.",
  },
];

function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-20 focus:rounded-md focus:bg-panel focus:px-3 focus:py-2 focus:text-[13px] focus:text-fg focus:outline-2 focus:outline-copper"
    >
      Skip to content
    </a>
  );
}

function Nav() {
  return (
    <header className="z-10 border-b border-line bg-canvas md:sticky md:top-0">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 max-[359px]:gap-2 max-[359px]:px-3">
        <Link href="/" className="flex items-center gap-2 rounded-md">
          <Cpu className="size-5 text-copper" aria-hidden />
          <span className="text-[15px] font-semibold tracking-tight">WireCross</span>
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-6 text-[13px] text-muted md:flex">
          <a href="#curriculum" className="hover:text-fg">Curriculum</a>
          <AccountLink className="hover:text-fg" />
          <a href="#architecture" className="hover:text-fg">Architecture</a>
          <a href={REPO} className="hover:text-fg" target="_blank" rel="noopener noreferrer">
            GitHub
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/path"
            className="flex h-9 items-center gap-1.5 rounded-lg bg-copper px-3 max-[359px]:px-2 text-[13px] font-semibold whitespace-nowrap text-canvas hover:bg-copper-hover"
          >
            Start Learning
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
      <nav aria-label="Sections" className="flex gap-5 border-t border-line px-5 text-[13px] text-muted md:hidden">
        <a href="#curriculum" className="py-2.5 hover:text-fg">Curriculum</a>
        <AccountLink className="py-2.5 hover:text-fg" />
        <a href="#architecture" className="py-2.5 hover:text-fg">Architecture</a>
        <a href={REPO} className="py-2.5 hover:text-fg" target="_blank" rel="noopener noreferrer">
          GitHub
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl gap-8 px-5 py-8 md:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center">
      <div>
        <h1 className="text-[40px] leading-[1.02] font-semibold tracking-[-0.035em] md:text-[56px]">
          TryHackMe for Hardware.
        </h1>
        <p className="mt-4 max-w-lg text-[17px] leading-7 text-muted">
          Learn how hardware gets hacked, and how to fix it, in about 10 minutes a day. Break the safe on this page to
          see how it works.
        </p>
        <Link
          href="/path"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-copper px-5 text-[15px] font-semibold text-canvas hover:bg-copper-hover"
        >
          <StartCta />
          <ArrowRight className="size-4" aria-hidden />
        </Link>
        <p className="mt-2 flex flex-wrap gap-x-5 text-[13px] text-muted">
          <Link href="/onboarding" className="py-2 underline hover:text-fg">Find your level</Link>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="py-2 underline hover:text-fg">
            View source<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <span className="py-2">Free. No hardware or sign-in needed.</span>
        </p>
      </div>
      <BreakThis />
    </section>
  );
}

function Curriculum() {
  return (
    <section id="curriculum" aria-labelledby="curriculum-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <h2 id="curriculum-title" className="text-[28px] font-semibold tracking-tight">
          {UNITS.length} units, {LAB_COUNT} labs
        </h2>
        <ol className="mt-6 border-t border-line-hover">
          {UNITS.map((unit) => (
            <li key={unit.id} className="border-b border-line">
              <Link href="/learn" className="grid gap-x-6 gap-y-1 py-4 hover:bg-panel md:grid-cols-[3rem_18rem_1fr] md:items-baseline md:px-2">
                <span className="font-mono text-xs text-muted tabular-nums">{String(unit.order).padStart(2, "0")}</span>
                <span>
                  <span className="block text-[15px] font-semibold">{unit.title}</span>
                  <span className="block text-[13px] leading-5 text-muted">{unit.description}</span>
                </span>
                <span className="font-mono text-xs leading-5 text-muted">
                  {labsInUnit(unit.id).map((lab) => lab.shortTitle).join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const MORE = [
  { href: "/challenges/daily", title: "Today’s lock", body: "One small puzzle a day, the same for everyone." },
  { href: "/challenges", title: "Challenges", body: "Break or repair a board without a walkthrough. Make one for others." },
  { href: "/build", title: "Build", body: "A simulated Arduino to wire, program and share with a link." },
  { href: "/courses", title: "Courses", body: "Short chapters to read, from your first pin to cloud devices." },
  { href: "/words", title: "Words", body: "Flashcards and a matching game for the terms." },
];

function MoreToDo() {
  return (
    <section aria-labelledby="more-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <h2 id="more-title" className="text-[28px] font-semibold tracking-tight">
          When you want something else
        </h2>
        <ul className="mt-6 max-w-3xl border-t border-line-hover">
          {MORE.map(({ href, title, body }) => (
            <li key={href} className="border-b border-line">
              <Link href={href} className="grid gap-x-6 gap-y-1 py-4 hover:bg-panel sm:grid-cols-[10rem_1fr] sm:items-baseline md:px-2">
                <span className="text-[15px] font-semibold">{title}</span>
                <span className="text-[15px] leading-[22px] text-muted">{body}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <h2 id="how-title" className="text-[28px] font-semibold tracking-tight">
          How a lab goes
        </h2>
        <ol className="mt-6 max-w-3xl divide-y divide-line">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid grid-cols-[3rem_6rem_1fr] items-baseline gap-x-3 py-3">
              <span className="font-mono text-xs text-copper tabular-nums">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="text-[15px] font-semibold">{step.title}</h3>
              <p className="text-[15px] leading-[22px] text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Architecture() {
  return (
    <section id="architecture" aria-labelledby="architecture-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <h2 id="architecture-title" className="text-[28px] font-semibold tracking-tight">
          What is real today
        </h2>
        <dl className="mt-6 divide-y divide-line border-y border-line">
          {PARTS.map((part) => (
            <div key={part.name} className="grid gap-x-6 gap-y-1 py-4 md:grid-cols-[10rem_15rem_1fr] md:items-baseline">
              <dt className="text-[15px] font-semibold">{part.name}</dt>
              <dd className="font-mono text-xs text-muted">{part.stack}</dd>
              <dd className="text-[13px] leading-5 text-muted">{part.note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-[13px] text-muted md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="size-4 text-copper" aria-hidden />
          <span className="font-semibold text-fg">WireCross</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-1">
          <Link href="/learn" className="py-2 hover:text-fg">Skill map</Link>
          <AccountLink className="py-2 hover:text-fg" />
          <Link href="/privacy" className="py-2 hover:text-fg">Privacy</Link>
          <a href={REPO} className="py-2 hover:text-fg" target="_blank" rel="noopener noreferrer">
            GitHub
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </nav>
      </div>
      <p className="mx-auto max-w-6xl px-5 pb-8 text-xs text-muted">
        Practise only on devices you own or are allowed to test. WireCross is not affiliated with TryHackMe.
      </p>
    </footer>
  );
}

export default function Home() {
  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <SkipLink />
      <Nav />
      <DeletedNotice />
      <main id="main" tabIndex={-1}>
        <Hero />
        <Curriculum />
        <HowItWorks />
        <MoreToDo />
        <Architecture />
      </main>
      <Footer />
    </div>
  );
}
