import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Cpu, ExternalLink } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ArduinoIcon, RaspberryPiIcon } from "@/components/icons/HardwareIcons";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { labsInUnit } from "@/lib/curriculum/seed-labs";
import { UNITS } from "@/lib/curriculum/units";

const REPO = "https://github.com/rtirumala2025/wirecross";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Sign-in links appear only once accounts are configured. */
const accountsAvailable = getCognitoConfig() !== null;

const STEPS = [
  {
    index: "01",
    title: "Inspect",
    body: "Map the topology and see what every wire carries.",
  },
  {
    index: "02",
    title: "Exploit",
    body: "Sniff, scan and replay against the board, then recover the flag.",
  },
  {
    index: "03",
    title: "Patch",
    body: "Rewrite the firmware or config and deploy. The lab checks each security property and keeps the fix across reloads.",
  },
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
    <header className="sticky top-0 z-10 border-b border-line bg-canvas/95">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" className="flex items-center gap-2 rounded-md">
          <Cpu className="size-5 text-copper" aria-hidden />
          <span className="text-[15px] font-semibold tracking-tight">WireCross</span>
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-6 text-[13px] text-muted md:flex">
          <a href="#curriculum" className="hover:text-fg">Curriculum</a>
          {accountsAvailable && <Link href="/login" className="hover:text-fg">Sign in</Link>}
          <a href="#architecture" className="hover:text-fg">Architecture</a>
          <a href={REPO} className="hover:text-fg" target="_blank" rel="noopener noreferrer">
            GitHub
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/learn"
            className="flex h-9 items-center gap-1.5 rounded-lg bg-copper px-3 text-[13px] font-semibold whitespace-nowrap text-canvas hover:opacity-90"
          >
            Start Learning
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
      <nav aria-label="Sections" className="flex gap-5 border-t border-line px-5 text-[13px] text-muted md:hidden">
        <a href="#curriculum" className="py-2.5 hover:text-fg">Curriculum</a>
        {accountsAvailable && <Link href="/login" className="py-2.5 hover:text-fg">Sign in</Link>}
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
    <section className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:py-24 lg:grid-cols-[1fr_1.05fr] lg:items-center">
      <div className="flex flex-col gap-6">
        <p className="w-fit rounded-full border border-line-hover px-3 py-1 text-[13px] text-muted">
          Hardware &amp; IoT Security Lab
        </p>
        <h1 className="text-[44px] leading-[1.05] font-semibold tracking-[-0.03em] md:text-[60px]">
          TryHackMe for Hardware.
        </h1>
        <p className="max-w-xl text-[17px] leading-7 text-muted">
          Intercept UART signals, exploit weak SSH configs, replay serial frames, and patch simulated
          firmware—right in your browser. No hardware needed.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/learn"
            className="flex h-11 items-center gap-2 rounded-lg bg-copper px-5 text-[15px] font-semibold text-canvas hover:opacity-90"
          >
            Open the Skill Map
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link
            href="/onboarding"
            className="flex h-11 items-center rounded-lg border border-line-hover px-5 text-[15px] font-semibold hover:border-muted"
          >
            Find your level
          </Link>
          <a
            href={REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 items-center gap-2 rounded-lg border border-line-hover px-5 text-[15px] font-semibold hover:border-muted"
          >
            View Source
            <ExternalLink className="size-4" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </div>

      <figure
        aria-label="Example topology: Arduino Uno connected to Raspberry Pi 3B+ over UART"
        className="m-0 rounded-xl border border-line bg-panel p-6"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4 rounded-lg border border-line bg-canvas p-4">
            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-lg bg-elevated">
              <RaspberryPiIcon className="size-11 text-muted" />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold">Raspberry Pi 3B+</p>
              <p className="text-[13px] text-muted">Serial monitor host</p>
            </div>
          </div>
          <div className="flex items-center gap-3 pl-7">
            <span className="h-10 w-px bg-copper" aria-hidden />
            <span className="rounded-md border border-copper px-2 py-0.5 font-mono text-xs text-copper tabular-nums">
              UART · 115200
            </span>
          </div>
          <div className="flex items-center gap-4 rounded-lg border border-line bg-canvas p-4">
            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-lg bg-elevated">
              <ArduinoIcon status="vulnerable" className="size-11 text-muted" />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold">Arduino Uno</p>
              <p className="text-[13px] text-vulnerable">Vulnerable · debug output on</p>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}

function Curriculum() {
  return (
    <section id="curriculum" aria-labelledby="curriculum-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-16">
        <h2 id="curriculum-title" className="text-[28px] font-semibold tracking-tight">
          Six units, eighteen labs.
        </h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted">
          Each lab starts on a simulated device. Attack it, then patch it and watch the fix hold.
        </p>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {UNITS.map((unit) => (
            <li key={unit.id}>
              <Link
                href="/learn"
                className="group flex h-full flex-col gap-3 rounded-xl border border-line bg-panel p-6 transition-colors duration-150 ease-standard hover:border-line-hover motion-reduce:transition-none"
              >
                <span className="font-mono text-xs text-muted tabular-nums">UNIT {String(unit.order).padStart(2, "0")}</span>
                <h3 className="text-[18px] leading-6 font-semibold">{unit.title}</h3>
                <p className="text-[15px] leading-6 text-muted">{unit.description}</p>
                <ul className="mt-auto flex flex-wrap gap-1 pt-2">
                  {labsInUnit(unit.id).map((lab) => (
                    <li key={lab.slug} className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">
                      {lab.shortTitle}
                    </li>
                  ))}
                </ul>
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
      <div className="mx-auto max-w-6xl px-5 py-16">
        <h2 id="how-title" className="text-[28px] font-semibold tracking-tight">
          How it works
        </h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.title} className="relative flex flex-col gap-3 border-t border-line pt-6">
              <span
                aria-hidden
                className="absolute -top-[5px] left-0 size-[9px] rounded-full bg-copper"
              />
              <p className="font-mono text-xs text-muted tabular-nums">{step.index}</p>
              <h3 className="text-[18px] font-semibold">{step.title}</h3>
              <p className="text-[15px] leading-6 text-muted">{step.body}</p>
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
      <div className="mx-auto max-w-6xl px-5 py-16">
        <h2 id="architecture-title" className="text-[28px] font-semibold tracking-tight">
          Architecture
        </h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted">
          Browser Sim runs every lab. The Live Hardware connection is not wired into the lab yet, so the lab
          shows a disconnected notice instead of simulated traffic.
        </p>
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {PARTS.map((part) => (
            <li
              key={part.name}
              className="grid gap-2 py-5 md:grid-cols-[160px_220px_1fr] md:items-baseline md:gap-6"
            >
              <p className="text-[15px] font-semibold">{part.name}</p>
              <p className="font-mono text-xs text-copper">{part.stack}</p>
              <p className="text-[13px] leading-5 text-muted">{part.note}</p>
            </li>
          ))}
        </ul>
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
          <span aria-hidden>·</span>
          <span>wirecross.vercel.app</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-1">
          <Link href="/learn" className="py-2 hover:text-fg">Skill map</Link>
          {accountsAvailable && <Link href="/login" className="py-2 hover:text-fg">Sign in</Link>}
          <a href="#curriculum" className="py-2 hover:text-fg">Curriculum</a>
          <a href="#architecture" className="py-2 hover:text-fg">Architecture</a>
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
      <main id="main" tabIndex={-1}>
        <Hero />
        <Curriculum />
        <HowItWorks />
        <Architecture />
      </main>
      <Footer />
    </div>
  );
}
