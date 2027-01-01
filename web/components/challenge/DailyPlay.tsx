"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { dailyBoard, dailyNumber, dailySlug } from "@/lib/challenges/daily";
import { challengeStepId } from "@/lib/challenges/solved";
import { useProgress } from "@/lib/storage/progress-store";
import { ChallengePlay } from "./ChallengePlay";

/** A result to paste into a chat. It gives nothing away about the solution. */
function Share({ day, sent }: { day: string; sent: number }) {
  const { streak } = useProgress();
  const [note, setNote] = useState("");
  const messages = `${sent} ${sent === 1 ? "message" : "messages"}`;
  return (
    <div className="mt-4">
      <p className="text-[13px] text-muted">You needed {messages}. Everyone gets the same lock today, and a new one tomorrow.</p>
      <button
        type="button"
        onClick={async () => {
          const text = `WireCross lock ${dailyNumber(day)}: open after ${messages}${streak > 1 ? `, ${streak} day streak` : ""}\n${window.location.origin}/challenges/daily`;
          try {
            await navigator.clipboard.writeText(text);
            setNote("Copied");
          } catch {
            setNote(text);
          }
        }}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover"
      >
        {note === "Copied" ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        {note === "Copied" ? "Copied" : "Copy my result"}
      </button>
      {note !== "" && note !== "Copied" && <p className="mt-2 text-[13px] break-words whitespace-pre-wrap text-muted">{note}</p>}
      <span role="status" className="sr-only">
        {note === "Copied" && "Result copied"}
      </span>
    </div>
  );
}

function Today({ today }: { today: string }) {
  // Fixed when the page opens, so midnight does not swap the board under the player.
  const [day] = useState(today);
  const [board] = useState(() => dailyBoard(day));
  const { progress } = useProgress();
  const [solvedBefore] = useState(() => challengeStepId(dailySlug(day)) in progress.path.steps);
  return (
    <ChallengePlay
      challenge={board}
      slug={dailySlug(day)}
      reward={(sent) => <Share day={day} sent={sent} />}
      banner={
        solvedBefore && (
          <p className="border-b border-line bg-elevated px-4 py-2 text-[13px]">You already opened today’s lock. Play it again if you like.</p>
        )
      }
    />
  );
}

export function DailyPlay() {
  const { hydrated, today } = useProgress();
  return hydrated ? <Today today={today} /> : <p className="py-16 text-center text-[13px] text-muted">Fetching today’s lock…</p>;
}
