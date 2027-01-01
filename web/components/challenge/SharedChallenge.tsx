"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useHash } from "@/components/workshop/useHash";
import { cleanChallenge } from "@/lib/challenges/clean";
import type { Challenge } from "@/lib/challenges/types";
import { unpack } from "@/lib/workshop/link";
import { ChallengePlay } from "./ChallengePlay";

function Opened({ packed }: { packed: string }) {
  const [challenge, setChallenge] = useState<Challenge | null | undefined>(undefined);
  useEffect(() => {
    let current = true;
    unpack(packed).then((value) => current && setChallenge(cleanChallenge(value)));
    return () => {
      current = false;
    };
  }, [packed]);

  if (challenge === undefined) return <p className="py-16 text-center text-[13px] text-muted">Opening the challenge…</p>;
  if (challenge === null) {
    return (
      <main className="px-4 py-16 text-center text-[15px]">
        <h1 className="font-semibold">This link is damaged or incomplete</h1>
        <p className="mt-1 text-muted">Ask for it again.</p>
        <Link href="/challenges" className="mt-4 inline-block underline">
          See all challenges
        </Link>
      </main>
    );
  }
  return (
    <ChallengePlay
      challenge={challenge}
      slug={null}
      banner={
        <p className="border-b border-line bg-elevated px-4 py-2 text-[13px]">
          <span className="font-semibold">Not reviewed.</span> Someone shared this with you, and we have not checked it.
        </p>
      }
    />
  );
}

export function SharedChallenge() {
  const hash = useHash();
  if (hash === null) return <p className="py-16 text-center text-[13px] text-muted">Opening the challenge…</p>;
  return <Opened key={hash} packed={hash.replace(/^c=/, "")} />;
}
