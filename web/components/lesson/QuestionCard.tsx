"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Question } from "@/lib/path/types";

/** One question: pick an answer, see why, continue. Number keys pick. */
export function QuestionCard({
  question,
  again,
  onAnswer,
  onContinue,
  onGuess,
}: {
  question: Question;
  /** It was missed earlier in this lesson. */
  again: boolean;
  onAnswer: (question: Question, correct: boolean) => void;
  onContinue: (question: Question, correct: boolean) => void;
  /** A right answer that was luck: review it again soon. */
  onGuess: (question: Question) => void;
}) {
  // Kept from the start: answering records a result, which must not read as an earlier miss.
  const [missedBefore] = useState(again);
  const [picked, setPicked] = useState<number | null>(null);
  const [guessed, setGuessed] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const choices = question.kind === "line" ? question.code.split("\n") : question.options;
  const correct = picked === question.answer;

  function pick(index: number) {
    if (picked !== null || !choices[index]?.trim()) return;
    setPicked(index);
    onAnswer(question, index === question.answer);
  }

  // Each new question is read from its heading; an answer moves on to the explanation.
  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    if (picked !== null) next.current?.focus();
  }, [picked]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const index = Number(event.key) - 1;
      if (event.metaKey || event.ctrlKey || event.altKey || !(index >= 0)) return;
      pick(index);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tone = (index: number) => {
    if (picked === null) return "border-line-hover hover:border-muted hover:bg-elevated";
    if (index === question.answer) return "border-hardened text-fg";
    if (index === picked) return "border-warning text-fg";
    return "border-line text-muted";
  };
  const mark = (index: number) => {
    if (picked === null || (index !== question.answer && index !== picked)) return null;
    const right = index === question.answer;
    const Icon = right ? Check : X;
    return (
      <>
        <Icon className={`size-4 shrink-0 ${right ? "text-hardened" : "text-warning"}`} aria-hidden />
        <span className="sr-only">{right ? "(correct answer)" : "(your answer)"}</span>
      </>
    );
  };

  return (
    <div className="panel-enter flex flex-1 flex-col">
      {missedBefore && <p className="mt-2 text-xs font-medium text-copper">Missed earlier. One more try</p>}
      <h2 ref={heading} tabIndex={-1} className="mt-2 text-[18px] leading-7 font-semibold outline-none">
        {question.q}
      </h2>

      {question.kind === "line" ? (
        <ol aria-label="Lines to choose from" className="mt-4 overflow-x-auto rounded-lg border border-line bg-terminal py-1">
          {choices.map((line, index) => (
            <li key={index}>
              <button
                type="button"
                disabled={picked !== null || !line.trim()}
                onClick={() => pick(index)}
                className={`flex min-h-9 w-full items-center gap-3 border-l-2 px-3 text-left font-mono text-[13px] ${
                  picked === null ? "border-transparent enabled:hover:border-copper enabled:hover:bg-elevated" : tone(index)
                }`}
              >
                <span aria-hidden className="w-4 shrink-0 text-right text-xs text-subtle tabular-nums">{index + 1}</span>
                <code className="flex-1 whitespace-pre">{line}</code>
                {mark(index)}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <>
          {question.code && (
            <pre tabIndex={0} className="mt-4 overflow-x-auto rounded-lg border border-line bg-terminal px-4 py-3 font-mono text-[13px] leading-5">
              {question.code}
            </pre>
          )}
          <ol aria-label="Answers" className="mt-5 flex flex-col gap-2">
            {choices.map((option, index) => (
              <li key={option}>
                <button
                  type="button"
                  disabled={picked !== null}
                  onClick={() => pick(index)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-lg border bg-panel px-3 py-2.5 text-left text-[15px] leading-[22px] ${tone(index)}`}
                >
                  <span aria-hidden className="w-4 shrink-0 font-mono text-xs text-muted">{index + 1}</span>
                  <span className="flex-1">{option}</span>
                  {mark(index)}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}

      <div aria-live="polite" className="mt-auto pt-6 sm:mt-0">
        {picked !== null && (
          <div className={`panel-enter rounded-lg border bg-panel p-4 ${correct ? "border-hardened" : "border-warning"}`}>
            <p className={`flex items-center gap-2 text-[15px] font-semibold ${correct ? "text-hardened" : "text-warning"}`}>
              {correct ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
              {correct ? "Right" : "Not quite. This one comes back"}
            </p>
            <p className="mt-1 text-[15px] leading-[22px]">{question.why}</p>
            <button
              ref={next}
              type="button"
              onClick={() => onContinue(question, correct)}
              className="mt-4 h-11 w-full rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover"
            >
              Continue
            </button>
            {correct && (
              <button
                type="button"
                aria-disabled={guessed}
                onClick={() => {
                  if (guessed) return;
                  setGuessed(true);
                  onGuess(question);
                }}
                className="mt-2 h-11 w-full rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted"
              >
                {guessed ? "It will come back tomorrow" : "I guessed. Ask me again"}
              </button>
            )}
            <a
              href={`https://github.com/rtirumala2025/wirecross/issues/new?title=${encodeURIComponent(`Question ${question.id}: `)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 flex min-h-8 items-center justify-center text-xs text-muted underline underline-offset-2 hover:text-fg"
            >
              Something wrong here? Report it on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
