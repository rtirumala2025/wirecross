"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { shuffle } from "@/lib/path/session";
import { pickDistinct, type Word } from "@/lib/path/words";

const PAIRS = 6;

interface Round {
  terms: Word[];
  meanings: Word[];
  matched: string[];
  misses: number;
  startedAt: number;
  /** Once every pair is found. */
  seconds: number | null;
}

function deal(words: Word[], now: number): Round {
  const terms = pickDistinct(shuffle(words, Math.random), PAIRS);
  return { terms, meanings: shuffle(terms, Math.random), matched: [], misses: 0, startedAt: now, seconds: null };
}

/** Pick a word, then its meaning, until all are paired. */
export function Match({ words }: { words: Word[] }) {
  const [round, setRound] = useState<Round | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [best, setBest] = useState<number | null>(null);

  const start = (event: React.MouseEvent) => {
    setPicked(null);
    setWrong(null);
    setRound(deal(words, event.timeStamp));
  };

  if (!round) {
    return (
      <div>
        <h2 className="text-[22px] leading-7 font-semibold tracking-tight">Match words and meanings</h2>
        <p className="mt-2 text-[15px] leading-[22px] text-muted">Six pairs. Pick a word, then the meaning that fits.</p>
        <button type="button" onClick={start} className="mt-6 h-11 w-full rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
          Start
        </button>
      </div>
    );
  }

  const { terms, meanings, matched, misses, seconds } = round;

  function choose(meaning: Word, now: number) {
    if (!round || picked === null) return;
    if (picked !== meaning.id) {
      setWrong(meaning.id);
      setRound({ ...round, misses: misses + 1 });
      return;
    }
    const found = [...matched, meaning.id];
    const time = found.length === terms.length ? Math.round((now - round.startedAt) / 1000) : null;
    setRound({ ...round, matched: found, seconds: time });
    if (time !== null) setBest(best === null ? time : Math.min(best, time));
    setPicked(null);
    setWrong(null);
  }

  return (
    <div className="flex flex-col">
      <div role="group" aria-label="Words" className="sticky top-0 z-10 -mx-4 flex flex-wrap gap-2 border-b border-line bg-canvas px-4 pb-3">
        {terms.map(({ id, term }) => {
          const done = matched.includes(id);
          return (
            <button
              key={id}
              type="button"
              disabled={done}
              aria-pressed={picked === id}
              onClick={() => {
                setPicked(id);
                setWrong(null);
              }}
              className={`flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-[13px] font-semibold ${
                done ? "border-line text-muted" : picked === id ? "border-copper bg-elevated" : "border-line-hover bg-panel hover:border-muted"
              }`}
            >
              {done && <Check className="size-3.5 text-hardened" aria-label="Matched" />}
              {term}
            </button>
          );
        })}
      </div>
      <p role="status" className="py-3 text-[13px] text-muted">
        {seconds !== null ? "" : wrong ? "Not that one. Try another meaning." : picked ? "Now pick its meaning." : "Pick a word."}
      </p>
      {seconds !== null ? (
        <div className="panel-enter">
          <h2 className="text-[28px] leading-9 font-semibold tracking-tight tabular-nums">{seconds} seconds</h2>
          <p className="mt-1 text-[15px] text-muted tabular-nums">
            {misses === 0 ? "No mistakes." : `${misses} ${misses === 1 ? "mistake" : "mistakes"}.`} Best this visit: {best} seconds.
          </p>
          <button type="button" onClick={start} className="mt-6 h-11 w-full rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Another six
          </button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {meanings
            .filter(({ id }) => !matched.includes(id))
            .map((word) => (
              <li key={word.id}>
                <button
                  type="button"
                  disabled={picked === null}
                  onClick={(event) => choose(word, event.timeStamp)}
                  className={`min-h-12 w-full rounded-lg border bg-panel px-3 py-2.5 text-left text-[13px] leading-5 enabled:hover:border-muted ${wrong === word.id ? "border-warning" : "border-line-hover"}`}
                >
                  {word.meaning}
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
