"use client";

import Link from "next/link";
import { CircleHelp, ScanSearch, Search, X } from "lucide-react";
import { useState } from "react";
import { CARDS } from "@/lib/assistant/reference";
import { reviewSketch, WEAKNESSES, type Tip } from "@/lib/assistant/review";
import { ask, type Answer } from "@/lib/assistant/search";

const PANEL = "assistant";
const STARTERS = ["Why is nothing printed?", "How do I remember something after a power cut?", "How do I wait without delay()?", "How do I stop people guessing?"];

const fromCard = (id: string): Answer[] => CARDS.filter((card) => card.id === id);

function AnswerCard({ answer, open }: { answer: Answer; open: boolean }) {
  return (
    <details open={open} className="rounded-lg border border-line-hover bg-panel">
      <summary className="cursor-pointer px-3 py-2.5 text-[15px] font-semibold">{answer.title}</summary>
      <div className="px-3 pb-3">
        <p className="text-[15px] leading-[22px]">{answer.body}</p>
        {answer.code && (
          <pre tabIndex={0} className="mt-2 overflow-x-auto rounded-md border border-line bg-terminal px-3 py-2 font-mono text-[13px] leading-5">
            {answer.code}
          </pre>
        )}
        {answer.href && (
          <Link href={answer.href} target="_blank" className="mt-2 inline-block text-[13px] font-medium underline">
            Read the chapter
          </Link>
        )}
      </div>
    </details>
  );
}

type Shown = { kind: "start" } | { kind: "answers"; question: string; answers: Answer[] } | { kind: "tips"; source: string; tips: Tip[] };

/** A help panel for anyone writing a sketch. It looks things up; nothing typed here leaves the browser. */
export function Assistant({ code, puzzle = false }: { code?: string; /** Keeps quiet about weaknesses, since finding them is the point. */ puzzle?: boolean }) {
  const [question, setQuestion] = useState("");
  const [shown, setShown] = useState<Shown>({ kind: "start" });

  async function search(text: string) {
    if (!text.trim()) return;
    setQuestion(text);
    setShown({ kind: "answers", question: text, answers: await ask(text) });
  }

  return (
    <>
      <button type="button" popoverTarget={PANEL} className="flex h-9 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
        <CircleHelp className="size-4" aria-hidden />
        <span className="max-sm:sr-only">Ask</span>
      </button>
      <div
        id={PANEL}
        popover="auto"
        role="dialog"
        aria-label="Ask for help"
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh w-[min(26rem,100vw)] overflow-y-auto border-l border-line-hover bg-canvas p-4 text-fg"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">Ask for help</h2>
          <button type="button" popoverTarget={PANEL} popoverTargetAction="hide" aria-label="Close" className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void search(question);
          }}
        >
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            aria-label="Your question"
            placeholder="How do I…"
            maxLength={200}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-md border border-input bg-terminal px-3 text-[15px] placeholder:text-muted"
          />
          <button type="submit" aria-label="Search" className="grid size-11 place-items-center rounded-md border border-line-hover hover:border-muted">
            <Search className="size-4" aria-hidden />
          </button>
        </form>
        {code !== undefined && (
          <button
            type="button"
            onClick={() => setShown({ kind: "tips", source: code, tips: reviewSketch(code).filter(({ card }) => !puzzle || !WEAKNESSES.includes(card ?? "")) })}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-line-hover text-[15px] font-semibold hover:border-muted"
          >
            <ScanSearch className="size-4" aria-hidden />
            Look over my code
          </button>
        )}

        <div aria-live="polite" className="mt-4 flex flex-col gap-3">
          {shown.kind === "start" && (
            <ul className="flex flex-col">
              {STARTERS.map((starter) => (
                <li key={starter} className="border-b border-line">
                  <button type="button" onClick={() => search(starter)} className="min-h-11 w-full py-2 text-left text-[15px] hover:underline">
                    {starter}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {shown.kind === "answers" && shown.answers.length === 0 && (
            <p className="text-[15px] leading-[22px]">
              Nothing here matches that. Try the name of the function or part, such as <span className="font-mono text-[13px]">millis</span> or “button”.
            </p>
          )}
          {shown.kind === "answers" && shown.answers.map((answer, index) => <AnswerCard key={`${shown.question}${answer.id}`} answer={answer} open={index === 0} />)}
          {shown.kind === "tips" && shown.source !== code && <p className="text-[13px] text-muted">You have changed the code since this look.</p>}
          {shown.kind === "tips" && shown.tips.length === 0 && <p className="text-[15px] leading-[22px]">{puzzle ? "No mistakes in the code itself. Finding its weakness is up to you." : "None of the usual slips. That does not prove it is right, so run it and try to break it."}</p>}
          {shown.kind === "tips" && (
            <ul className="flex flex-col gap-3">
              {shown.tips.map(({ line, title, why, card }) => (
                <li key={`${line}${title}`} className="rounded-lg border border-line-hover bg-panel px-3 py-2.5">
                  <p className="font-mono text-xs text-muted">Line {line}</p>
                  <p className="text-[15px] leading-5 font-semibold">{title}</p>
                  <p className="mt-1 text-[13px] leading-5">{why}</p>
                  {card && (
                    <button type="button" onClick={() => setShown({ kind: "answers", question: title, answers: fromCard(card) })} className="mt-1 min-h-8 text-[13px] font-medium underline">
                      Tell me more
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-6 text-xs leading-4 text-muted">Answers come from our own notes and courses, matched by the words you type. Your question and code stay in this browser.</p>
      </div>
    </>
  );
}
