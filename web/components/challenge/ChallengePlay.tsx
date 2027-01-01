"use client";

import Link from "next/link";
import { ArrowLeft, Check, EyeOff, Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import { Assistant } from "@/components/assistant/Assistant";
import { BoardControls } from "@/components/board/BoardControls";
import { Parts, restingInputs } from "@/components/board/Parts";
import { SerialMonitor } from "@/components/board/SerialMonitor";
import { useBoard } from "@/components/board/useBoard";
import { CodeEditor } from "@/components/CodeEditor";
import { CheckList, Problem } from "@/components/project/Results";
import { ThemeToggle } from "@/components/ThemeToggle";
import { sameAnswer } from "@/lib/challenges/clean";
import { beats } from "@/lib/challenges/script";
import { challengeCodeKey, challengeStepId } from "@/lib/challenges/solved";
import { KINDS, LEVELS, type BreakChallenge, type Challenge, type FixChallenge, type HardwareChallenge } from "@/lib/challenges/types";
import { runJobInWorker } from "@/lib/projects/run-job";
import type { CheckResult } from "@/lib/projects/types";
import { finishLesson, updateProject, useProgress } from "@/lib/storage/progress-store";

const PRIMARY = "flex h-11 w-full items-center justify-center rounded-lg bg-copper px-4 text-[15px] font-semibold text-canvas enabled:hover:bg-copper-hover disabled:opacity-60";
const FIELD = "h-11 w-full rounded-md border border-input bg-terminal px-3 text-[15px]";

const paragraphs = (text: string) => text.split(/\n\s*\n/).filter((part) => part.trim());

function Prose({ text }: { text: string }) {
  return paragraphs(text).map((part, index) => (
    <p key={index} className="mt-3 text-[15px] leading-[22px] break-words whitespace-pre-line">
      {part}
    </p>
  ));
}

function Hints({ hints }: { hints: string[] }) {
  const [shown, setShown] = useState(0);
  if (hints.length === 0) return null;
  return (
    <div className="mt-5">
      <ol className="flex flex-col gap-2">
        {hints.slice(0, shown).map((hint, index) => (
          <li key={index} className="rounded-lg border border-line bg-panel px-3 py-2.5 text-[13px] leading-5 break-words">
            {hint}
          </li>
        ))}
      </ol>
      {shown < hints.length && (
        <button type="button" onClick={() => setShown(shown + 1)} className="mt-2 flex h-9 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
          <Lightbulb className="size-4 text-gold" aria-hidden />
          {shown === 0 ? "Hint" : "Another hint"}
        </button>
      )}
    </div>
  );
}

function Brief({ challenge, solved, reward, children }: { challenge: Challenge; solved: boolean; reward?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="p-4">
      <p className="text-xs text-muted">
        {KINDS[challenge.kind].label} · {LEVELS[challenge.level]}
        {challenge.author && ` · by ${challenge.author}`}
      </p>
      <Prose text={challenge.about} />
      {children}
      {/* Announced when it appears, since solving often happens in another pane. */}
      <div role="status">
        {solved && (
          <section className="mt-5 rounded-lg border border-hardened bg-panel p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-hardened">
              <Check className="size-4" aria-hidden />
              Solved
            </h2>
            <Prose text={challenge.explanation} />
            {reward}
            <Link href="/challenges" className="mt-4 flex h-11 items-center justify-center rounded-lg border border-line-hover text-[15px] font-semibold hover:border-muted">
              More challenges
            </Link>
          </section>
        )}
      </div>
      {!solved && <Hints hints={challenge.hints} />}
    </div>
  );
}

type Reward = (sent: number) => React.ReactNode;
type Others = { slug: string; title: string }[];

function OnBoard({ challenge, solved, code, reward, onCode, onSolved }: { challenge: BreakChallenge | FixChallenge; solved: boolean; code: string; reward?: Reward; onCode: (code: string) => void; onSolved: () => void }) {
  const { kind, parts } = challenge;
  const { runner, state } = useBoard();
  const [view, setView] = useState("Brief");
  const [ran, setRan] = useState("");
  /** Messages sent before it was solved. */
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ source: string; checks?: CheckResult[]; problem?: { message: string; line?: number } } | null>(null);
  const sealed = kind === "break" && challenge.hidden;
  const views = sealed ? ["Brief", "Board"] : ["Brief", "Code", "Board"];
  const pane = (name: string) => (view === name ? "flex" : "hidden lg:flex");
  const fault = ran === code ? state.fault : null;
  const problem = result?.source === code ? result.problem : undefined;

  useEffect(() => restingInputs(parts).forEach(([pin, value]) => runner.setInput(pin, value)), [parts, runner]);

  useEffect(() => {
    if (kind !== "break") return;
    return runner.subscribe(() => {
      const { rose, lines } = runner.getState();
      const printed = lines.flatMap((line) => (line.kind === "out" ? line.text : [])).join("\n");
      if (beats(challenge.win, rose, printed)) onSolved();
    });
  }, [challenge, kind, onSolved, runner]);

  async function check() {
    if (kind !== "fix" || busy) return;
    setBusy(true);
    try {
      const answer = await runJobInWorker({ kind: "tests", source: code, script: challenge.tests });
      if (answer.kind === "problem") setResult({ source: code, problem: answer.problem });
      if (answer.kind !== "check") return;
      setResult({ source: code, checks: answer.checks });
      if (answer.checks.every(({ passed }) => passed)) onSolved();
    } catch (error) {
      setResult({ source: code, problem: { message: error instanceof Error ? error.message : String(error) } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div role="group" aria-label="View" className="flex shrink-0 border-b border-line bg-panel lg:hidden">
        {views.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => setView(name)}
            className={`h-11 flex-1 border-b-2 text-[13px] font-medium ${view === name ? "border-copper" : "border-transparent text-muted"}`}
          >
            {name === "Brief" && solved ? "Solved" : name}
          </button>
        ))}
      </div>
      <main className={`flex min-h-0 flex-1 lg:grid ${sealed ? "lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)]" : "lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)_minmax(18rem,22rem)]"}`}>
        <section aria-label="Brief" className={`${pane("Brief")} min-w-0 flex-1 flex-col overflow-y-auto border-line lg:border-r`}>
          <Brief challenge={challenge} solved={solved} reward={reward?.(sent)}>
            {sealed && (
              <p className="mt-4 flex items-center gap-2 text-[13px] text-muted">
                <EyeOff className="size-4 shrink-0" aria-hidden />
                The code is hidden. Work from the outside.
              </p>
            )}
            {kind === "fix" && (
              <div className="mt-5 flex flex-col gap-3">
                <button type="button" onClick={check} disabled={busy} className={PRIMARY}>
                  {busy ? "Testing…" : "Test my fix"}
                </button>
                <div role="status" className="flex flex-col gap-3">
                  {problem && <Problem {...problem} />}
                  {result?.checks && <CheckList checks={result.checks} />}
                  {result?.checks && result.source !== code && <p className="text-[13px] text-muted">You have changed the code since this test.</p>}
                </div>
              </div>
            )}
          </Brief>
        </section>
        {!sealed && (
          <section aria-label="Code" className={`${pane("Code")} min-w-0 flex-1 flex-col`}>
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-line bg-panel px-3">
              <span className="font-mono text-[13px] text-muted">sketch.ino</span>
              {kind === "fix" ? (
                code !== challenge.code && (
                  <button type="button" onClick={() => onCode(challenge.code)} className="h-8 rounded-md px-2 text-[13px] text-muted hover:text-fg">
                    Original code
                  </button>
                )
              ) : (
                <span className="text-xs text-muted">Read only</span>
              )}
            </div>
            <CodeEditor file="sketch.ino" code={code} onChange={kind === "fix" ? onCode : undefined} errorLine={fault?.line ?? problem?.line} />
          </section>
        )}
        <section aria-label="Board" className={`${pane("Board")} min-w-0 flex-1 flex-col border-line lg:border-l`}>
          <div className="flex flex-col gap-3 border-b border-line bg-panel p-3">
            <BoardControls
              state={state}
              onRun={() => {
                // A break-in starts on a fresh chip, so a lockout cannot end the game.
                if (kind === "break") runner.eraseMemory();
                setRan(code);
                runner.run(code);
              }}
              onStop={() => runner.stop()}
              onPower={() => runner.powerCycle()}
              onErase={kind === "fix" ? () => runner.eraseMemory() : undefined}
            />
            <Parts parts={parts} state={state} onInput={runner.setInput} />
            {fault && <Problem {...fault} />}
            {solved && kind === "break" && (
              <p className="flex items-center gap-2 text-[13px] font-medium text-hardened">
                <Check className="size-4" aria-hidden />
                You’re in. The brief explains why it worked.
              </p>
            )}
          </div>
          <SerialMonitor
            state={state}
            onSend={(line) => {
              if (!solved && state.status === "running") setSent(sent + 1);
              runner.send(line);
            }}
          />
        </section>
      </main>
    </>
  );
}

function OnBench({ challenge, solved, reward, onSolved }: { challenge: HardwareChallenge; solved: boolean; reward?: React.ReactNode; onSolved: () => void }) {
  const [answer, setAnswer] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-xl">
        <Brief challenge={challenge} solved={solved} reward={reward}>
          <h2 className="mt-6 text-[15px] font-semibold">You need</h2>
          <ul className="mt-2 list-disc pl-5 text-[15px] leading-[22px] marker:text-muted">
            {challenge.needs.map((item, index) => (
              <li key={index} className="mt-1 break-words">
                {item}
              </li>
            ))}
          </ul>
          <h2 className="mt-6 text-[15px] font-semibold">Steps</h2>
          <ol className="mt-2 list-decimal pl-5 text-[15px] leading-[22px] marker:text-muted">
            {challenge.steps.map((item, index) => (
              <li key={index} className="mt-2 break-words">
                {item}
              </li>
            ))}
          </ol>
          <p className="mt-5 text-[13px] leading-5 text-muted">Work on your own equipment, at battery or USB voltage. Never open anything that plugs into the wall.</p>
          <form
            className="mt-5 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const right = sameAnswer(answer, challenge.answer);
              setWrong(!right);
              if (right) onSolved();
            }}
          >
            <label htmlFor="bench-answer" className="text-[15px] font-semibold">
              {challenge.question}
            </label>
            <input id="bench-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} autoComplete="off" className={FIELD} />
            <p role="status" className="text-[13px] text-warning empty:hidden">
              {wrong && "Not what we expected. Check the wiring and read it again."}
            </p>
            <button type="submit" className={PRIMARY}>
              Check my answer
            </button>
          </form>
        </Brief>
      </div>
    </main>
  );
}

/** Plays one challenge. Without a slug it came from a link, so nothing about it is saved. */
export function ChallengePlay({ challenge, slug, banner, reward, others }: { challenge: Challenge; slug: string | null; banner?: React.ReactNode; reward?: Reward; others?: Others }) {
  const { progress } = useProgress();
  const [local, setLocal] = useState<{ solved: boolean; code: string | null }>({ solved: false, code: null });
  const starter = challenge.kind === "hardware" ? "" : challenge.code;
  const code = (slug && challenge.kind === "fix" ? progress.path.projects[challengeCodeKey(slug)]?.code : local.code) ?? starter;
  const solved = local.solved;
  const next = others?.find((other) => !progress.path.steps[challengeStepId(other.slug)]);
  const onward = next && (
    <Link href={`/challenges/${next.slug}`} className={`mt-4 ${PRIMARY}`}>
      Next: {next.title}
    </Link>
  );

  const [onSolved] = useState(() => () => {
    setLocal((now) => (now.solved ? now : { ...now, solved: true }));
  });
  useEffect(() => {
    if (solved && slug) finishLesson(challengeStepId(slug), 100);
  }, [solved, slug]);

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
        <Link href="/challenges" aria-label="Back to challenges" className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{challenge.title || "Untitled challenge"}</h1>
        <Assistant code={challenge.kind === "fix" ? code : undefined} puzzle />
        <ThemeToggle />
      </header>
      {banner}
      {challenge.kind === "hardware" ? (
        <OnBench challenge={challenge} solved={solved} reward={onward} onSolved={onSolved} />
      ) : (
        <OnBoard
          challenge={challenge}
          solved={solved}
          code={code}
          reward={reward ?? (onward ? () => onward : undefined)}
          onCode={(next) => (slug ? updateProject(challengeCodeKey(slug), { code: next }) : setLocal((now) => ({ ...now, code: next })))}
          onSolved={onSolved}
        />
      )}
    </div>
  );
}
