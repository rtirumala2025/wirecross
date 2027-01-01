"use client";

import { ArrowUpRight, CircuitBoard, Link2, Unlock, Wrench } from "lucide-react";
import { useId, useState } from "react";
import { CodeEditor } from "@/components/CodeEditor";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { CheckList, Problem } from "@/components/project/Results";
import { Wiring } from "@/components/workshop/Wiring";
import { newChallenge, saveDraft, useDraft } from "@/lib/challenges/draft";
import { playPath, submission } from "@/lib/challenges/share";
import { KINDS, LEVELS, LIMITS, type BreakChallenge, type Challenge, type ChallengeKind, type FixChallenge, type HardwareChallenge } from "@/lib/challenges/types";
import { runJobInWorker } from "@/lib/projects/run-job";
import type { CheckResult } from "@/lib/projects/types";
import { PART_KINDS } from "@/lib/sim/parts";

const INPUT = "mt-1 w-full rounded-md border border-input bg-terminal px-3 text-[15px]";
const SECONDARY = "flex h-11 items-center justify-center gap-2 rounded-lg border border-line-hover px-4 text-[15px] font-semibold hover:border-muted";
const ICONS = { break: Unlock, fix: Wrench, hardware: CircuitBoard } as const;
const START_OVER = "maker-start-over";

const STEPS_HELP = [
  ["send 1234", "type a line"],
  ["hold 4 500", "hold the button on pin 4 for 500 ms"],
  ["set A0 900", "turn the sensor on A0 to 900"],
  ["wait 2000", "let 2 seconds pass"],
  ["power", "cut the power and restore it"],
];
const EXPECT_HELP = [
  ["on 8 / off 8", "pin 8 went on, or stayed off, since the last step"],
  ["says Welcome", "it printed this since the last step"],
  ["never 1234", "it has not printed this during the test"],
];

function Field({ label, help, value, max, rows, onChange, mono = false }: { label: string; help?: string; value: string; max: number; rows?: number; onChange: (value: string) => void; mono?: boolean }) {
  const id = useId();
  const shared = { id, value, maxLength: max, "aria-describedby": help ? `${id}-help` : undefined };
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      {help && (
        <p id={`${id}-help`} className="text-[13px] leading-5 text-muted">
          {help}
        </p>
      )}
      {rows ? (
        <textarea {...shared} rows={rows} spellCheck={!mono} onChange={(event) => onChange(event.target.value)} className={`${INPUT} resize-y py-2 leading-[22px] ${mono ? "font-mono text-[13px]" : ""}`} />
      ) : (
        <input {...shared} onChange={(event) => onChange(event.target.value)} className={`${INPUT} h-11`} />
      )}
    </div>
  );
}

/** One item per line. */
const Lines = ({ label, help, items, max, count, onChange }: { label: string; help: string; items: string[]; max: number; count: number; onChange: (items: string[]) => void }) => (
  <Field
    label={label}
    help={help}
    rows={4}
    max={max * count}
    value={items.join("\n")}
    onChange={(text) => onChange(text ? text.split("\n").slice(0, count).map((line) => line.slice(0, max)) : [])}
  />
);

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 flex flex-col gap-4 border-t border-line-hover pt-5">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Code({ label, code, onChange }: { label: string; code: string; onChange: (code: string) => void }) {
  return (
    <div>
      <p className="text-[13px] font-semibold">{label}</p>
      <div className="mt-1 flex h-80 flex-col overflow-hidden rounded-lg border border-line-hover">
        <CodeEditor file={`${label}.ino`} code={code} onChange={onChange} />
      </div>
    </div>
  );
}

function ScriptHelp({ rows }: { rows: string[][] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[13px] leading-5">
      {rows.map(([step, means]) => (
        <div key={step} className="contents">
          <dt className="font-mono">{step}</dt>
          <dd className="text-muted">{means}</dd>
        </div>
      ))}
    </dl>
  );
}

type Edit = (change: Partial<BreakChallenge> | Partial<FixChallenge> | Partial<HardwareChallenge>) => void;

const WiringBox = ({ draft, edit }: { draft: BreakChallenge | FixChallenge; edit: Edit }) => (
  <div className="overflow-hidden rounded-lg border border-line-hover [&>details]:border-b-0">
    <Wiring parts={draft.parts} onChange={(parts) => edit({ parts })} />
  </div>
);

function BreakParts({ draft, edit }: { draft: BreakChallenge; edit: Edit }) {
  const { win } = draft;
  const goal = useId();
  return (
    <>
      <Part title="The board">
        <Code label="Sketch to break into" code={draft.code} onChange={(code) => edit({ code })} />
        <WiringBox draft={draft} edit={edit} />
        <label className="flex min-h-11 items-center gap-3 text-[15px]">
          <input type="checkbox" checked={draft.hidden} onChange={(event) => edit({ hidden: event.target.checked })} className="size-5 accent-copper" />
          Hide the sketch from players
        </label>
      </Part>
      <Part title="The goal">
        <div>
          <label htmlFor={goal} className="text-[13px] font-semibold">
            It is solved when
          </label>
          <select id={goal} value={"on" in win ? win.on : "says"} onChange={(event) => edit({ win: event.target.value === "says" ? { says: "" } : { on: Number(event.target.value) } })} className={`${INPUT} h-11`}>
            {PART_KINDS.led.pins.map((pin) => (
              <option key={pin} value={pin}>
                Pin {pin} goes on
              </option>
            ))}
            <option value="says">The board prints a text</option>
          </select>
        </div>
        {"says" in win && <Field label="Text it must print" value={win.says} max={LIMITS.says} onChange={(says) => edit({ win: { says } })} />}
        <Field label="Your solution" help="Prove it can be done. One step per line. Players never see this." rows={5} mono value={draft.solution} max={LIMITS.script} onChange={(solution) => edit({ solution })} />
        <ScriptHelp rows={STEPS_HELP} />
      </Part>
    </>
  );
}

function FixParts({ draft, edit }: { draft: FixChallenge; edit: Edit }) {
  return (
    <>
      <Part title="The faulty board">
        <Code label="Faulty sketch" code={draft.code} onChange={(code) => edit({ code })} />
        <WiringBox draft={draft} edit={edit} />
      </Part>
      <Part title="What counts as fixed">
        <Field
          label="Tests"
          help="Start each test with # and its name. Every test begins on a fresh board. Players see the names and what went wrong."
          rows={12}
          mono
          value={draft.tests}
          max={LIMITS.script}
          onChange={(tests) => edit({ tests })}
        />
        <ScriptHelp rows={[...STEPS_HELP, ...EXPECT_HELP]} />
        <Code label="Fixed sketch" code={draft.solution} onChange={(solution) => edit({ solution })} />
        <p className="-mt-2 text-[13px] text-muted">This proves the tests can pass. Players never see it.</p>
      </Part>
    </>
  );
}

function HardwareParts({ draft, edit }: { draft: HardwareChallenge; edit: Edit }) {
  return (
    <Part title="On the bench">
      <p className="text-[13px] leading-5 text-muted">Battery or USB power only. No mains voltage, and nobody else’s equipment.</p>
      <Lines label="Parts" help="One per line." items={draft.needs} max={LIMITS.line} count={LIMITS.lines} onChange={(needs) => edit({ needs })} />
      <Lines label="Steps" help="One per line." items={draft.steps} max={LIMITS.hint} count={LIMITS.lines} onChange={(steps) => edit({ steps })} />
      <Field label="Question" help="Ask for something they only know after doing it." value={draft.question} max={LIMITS.hint} onChange={(question) => edit({ question })} />
      <Field label="Answer" help="Short. Capital letters and full stops do not matter." value={draft.answer} max={LIMITS.says} onChange={(answer) => edit({ answer })} />
    </Part>
  );
}

function Share({ draft }: { draft: Challenge }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ of: Challenge; checks: CheckResult[]; play: string; submit: string; pasteLink: boolean } | null>(null);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const current = result?.of === draft ? result : null;
  const ready = current?.checks.every(({ passed }) => passed);

  async function check() {
    setBusy(true);
    setProblem("");
    setNote("");
    try {
      const answer = await runJobInWorker({ kind: "vet", challenge: draft });
      if (answer.kind !== "check") return;
      const { url, pasteLink } = await submission(draft);
      setResult({ of: draft, checks: answer.checks, play: await playPath(draft), submit: url, pasteLink });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    const link = `${window.location.origin}${current!.play}`;
    try {
      await navigator.clipboard.writeText(link);
      setNote("Link copied. The whole challenge is inside it, answer included.");
    } catch {
      setNote(link);
    }
  }

  return (
    <Part title="Check and share">
      <button type="button" onClick={check} disabled={busy} className="flex h-11 items-center justify-center rounded-lg bg-copper text-[15px] font-semibold text-canvas enabled:hover:bg-copper-hover disabled:opacity-60">
        {busy ? "Checking…" : "Check my challenge"}
      </button>
      <div role="status" className="flex flex-col gap-3">
        {problem && <Problem message={problem} />}
        {current && <CheckList checks={current.checks} />}
        {result && !current && !busy && <p className="text-[13px] text-muted">You have made changes since the last check.</p>}
      </div>
      {ready && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <a href={current!.play} target="_blank" className={SECONDARY}>
              Play it
            </a>
            <button type="button" onClick={copy} className={SECONDARY}>
              <Link2 className="size-4" aria-hidden />
              Copy link
            </button>
          </div>
          <p role="status" className="max-h-24 overflow-y-auto text-[13px] break-all empty:hidden">
            {note}
          </p>
          <div className="rounded-lg border border-line-hover bg-panel p-4">
            <h3 className="text-[15px] font-semibold">Publish it for everyone</h3>
            <p className="mt-1 text-[13px] leading-5 text-muted">
              This opens GitHub with the form filled in. You post it there, in public, from your own GitHub account. We read and play each one before it goes on the site.
            </p>
            <a href={current!.submit} target="_blank" rel="noreferrer" onClick={current!.pasteLink ? copy : undefined} className={`mt-3 ${SECONDARY}`}>
              Submit for review
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
          </div>
        </>
      )}
    </Part>
  );
}

function Editor({ draft }: { draft: Challenge }) {
  const [unsaved, setUnsaved] = useState(false);
  // Every field written here belongs to this draft's own kind.
  const edit: Edit = (change) => setUnsaved(!saveDraft({ ...draft, ...change } as Challenge));
  return (
    <>
      <div className="mt-4 flex items-center justify-between gap-3 text-[13px]">
        <p className="text-muted">{KINDS[draft.kind].label}. Saved in this browser as you type</p>
        <button type="button" popoverTarget={START_OVER} className="h-9 shrink-0 rounded-md px-2 text-muted hover:text-fg">
          Start over
        </button>
      </div>
      {unsaved && <Problem message="This browser is not saving. Copy the link before you leave." />}
      <Part title="The story">
        <Field label="Title" value={draft.title} max={LIMITS.title} onChange={(title) => edit({ title })} />
        <Field label="Story and goal" help="What is this device, and what should the player do? Leave an empty line between paragraphs." rows={5} value={draft.about} max={LIMITS.about} onChange={(about) => edit({ about })} />
        <fieldset>
          <legend className="text-[13px] font-semibold">Difficulty</legend>
          <div className="mt-1 flex gap-4">
            {([1, 2, 3] as const).map((level) => (
              <label key={level} className="flex min-h-11 items-center gap-2 text-[15px]">
                <input type="radio" name="level" checked={draft.level === level} onChange={() => edit({ level })} className="size-5 accent-copper" />
                {LEVELS[level]}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Nickname (optional)" help="Shown with the challenge. Do not use your full name." value={draft.author} max={LIMITS.author} onChange={(author) => edit({ author })} />
      </Part>
      {draft.kind === "break" && <BreakParts draft={draft} edit={edit} />}
      {draft.kind === "fix" && <FixParts draft={draft} edit={edit} />}
      {draft.kind === "hardware" && <HardwareParts draft={draft} edit={edit} />}
      <Part title="Help and lesson">
        <Lines label="Hints" help={`Up to ${LIMITS.hints}, one per line, from gentle to strong. They are shown one at a time.`} items={draft.hints} max={LIMITS.hint} count={LIMITS.hints} onChange={(hints) => edit({ hints })} />
        <Field label="What it teaches" help="Shown after solving. Why did it work, and how would you prevent it on a real device?" rows={5} value={draft.explanation} max={LIMITS.explanation} onChange={(explanation) => edit({ explanation })} />
      </Part>
      <Share draft={draft} />
      <ConfirmPopover id={START_OVER} title="Start over?" message="This draft is erased from this browser." action="Erase" onConfirm={() => saveDraft(null)} className="top-1/3 left-1/2 -translate-x-1/2" />
    </>
  );
}

export function Maker() {
  const { hydrated, draft } = useDraft();
  if (!hydrated) return <p className="py-16 text-center text-[13px] text-muted">Opening your draft…</p>;
  if (draft) return <Editor draft={draft} />;
  return (
    <div className="mt-6 flex flex-col gap-3">
      {(Object.keys(KINDS) as ChallengeKind[]).map((kind) => {
        const Icon = ICONS[kind];
        return (
          <button key={kind} type="button" onClick={() => saveDraft(newChallenge(kind))} className="flex items-center gap-4 rounded-lg border border-line-hover bg-panel p-4 text-left hover:border-muted">
            <Icon className="size-5 shrink-0 text-copper" aria-hidden />
            <span>
              <span className="block text-[15px] font-semibold">{KINDS[kind].label}</span>
              <span className="text-[13px] text-muted">{KINDS[kind].about}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
