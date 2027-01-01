"use client";

import { Check, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { shuffle } from "@/lib/path/session";
import { wordsStepId, type Word } from "@/lib/path/words";
import { finishLesson, hydrateProgress, recordAnswer } from "@/lib/storage/progress-store";

/** Cards in one sitting: about four minutes. */
const SITTING = 10;

interface Run {
  queue: Word[];
  total: number;
  /** First tries, by word id. */
  results: Record<string, boolean>;
  turn: number;
}

/** New words first, then the ones remembered least. */
function begin(words: Word[]): Run {
  const { cards } = hydrateProgress().path;
  const rank = (word: Word) => (cards[word.id] ? cards[word.id].box + 1 : 0);
  const queue = shuffle(words, Math.random)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, SITTING);
  return { queue, total: queue.length, results: {}, turn: 0 };
}

function Card({ word, onAnswer }: { word: Word; onAnswer: (knew: boolean) => void }) {
  const [shown, setShown] = useState(false);
  const top = useRef<HTMLParagraphElement>(null);
  const knew = useRef<HTMLButtonElement>(null);
  useEffect(() => top.current?.focus(), []);
  useEffect(() => {
    if (shown) knew.current?.focus();
  }, [shown]);

  return (
    <div className="panel-enter flex flex-1 flex-col">
      <div className="flex min-h-64 flex-col justify-center rounded-lg border border-line-hover bg-panel p-6 text-center">
        <p ref={top} tabIndex={-1} className="text-[18px] leading-7 outline-none">
          {word.meaning}
        </p>
        <p aria-live="polite" className="mt-5 min-h-9 text-[22px] leading-9 font-semibold">
          {shown ? word.term : <span className="text-[13px] font-normal text-muted">Say the word, then check.</span>}
        </p>
      </div>
      <div className="mt-auto flex gap-2 pt-6 sm:mt-0">
        {shown ? (
          <>
            <button type="button" onClick={() => onAnswer(false)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-line-hover text-[15px] font-semibold hover:border-muted">
              <RotateCcw className="size-4" aria-hidden />
              Not yet
            </button>
            <button ref={knew} type="button" onClick={() => onAnswer(true)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
              <Check className="size-4" aria-hidden />I knew it
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setShown(true)} className="h-12 w-full rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Show the word
          </button>
        )}
      </div>
    </div>
  );
}

/** Recall practice: see the meaning, say the word, then be honest about it. */
export function Cards({ set, words, onMatch }: { set: string; words: Word[]; onMatch: () => void }) {
  const [run, setRun] = useState<Run | null>(null);

  if (!run) {
    return (
      <div className="flex flex-1 flex-col">
        <h2 className="text-[22px] leading-7 font-semibold tracking-tight">Do you know the word?</h2>
        <p className="mt-2 text-[15px] leading-[22px] text-muted">
          You see a meaning. Say the word out loud or in your head, then check yourself. Trying to remember is what makes it stick, even when you get it wrong.
        </p>
        <button type="button" onClick={() => setRun(begin(words))} className="mt-6 h-11 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
          Start {Math.min(SITTING, words.length)} cards
        </button>
        <details className="mt-6 rounded-lg border border-line">
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-[13px] font-medium">Read all {words.length} words first</summary>
          <dl className="divide-y divide-line border-t border-line px-4 text-[13px] leading-5">
            {words.map(({ id, term, meaning }) => (
              <div key={id} className="py-2.5">
                <dt className="font-medium">{term}</dt>
                <dd className="text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    );
  }

  const [word] = run.queue;
  if (!word) {
    const first = Object.values(run.results).filter(Boolean).length;
    return (
      <div className="panel-enter flex flex-1 flex-col" role="status">
        <h2 className="text-[28px] leading-9 font-semibold tracking-tight">Done for now</h2>
        <p className="mt-1 text-[15px] text-muted tabular-nums">
          You knew {first} of {run.total} right away.{first < run.total && " The others come back tomorrow."}
        </p>
        <div className="mt-8 flex flex-col gap-2">
          <button type="button" onClick={() => setRun(begin(words))} className="h-11 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            {words.length > SITTING ? "More cards" : "Go again"}
          </button>
          <button type="button" onClick={onMatch} className="h-11 rounded-lg border border-line-hover text-[15px] font-semibold hover:border-muted">
            Play the matching game
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <p className="mb-3 text-xs text-muted tabular-nums">
        {run.queue.length} left{word.id in run.results && " · one more try"}
      </p>
      <Card
        key={run.turn}
        word={word}
        onAnswer={(knew) => {
          const first = !(word.id in run.results);
          const results = first ? { ...run.results, [word.id]: knew } : run.results;
          const queue = knew ? run.queue.slice(1) : [...run.queue.slice(1), word];
          if (first) recordAnswer(word.id, knew);
          if (queue.length === 0) finishLesson(wordsStepId(set), Math.round((Object.values(results).filter(Boolean).length / run.total) * 100));
          setRun({ ...run, queue, results, turn: run.turn + 1 });
        }}
      />
    </>
  );
}
