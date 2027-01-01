"use client";

import { ArrowLeft, Copy, Link2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Assistant } from "@/components/assistant/Assistant";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { SiteHeader } from "@/components/SiteHeader";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cleanBoard } from "@/lib/workshop/board-data";
import { pack, unpack } from "@/lib/workshop/link";
import { addCreation, removeCreation, updateCreation, useWorkshop, workshopFull } from "@/lib/workshop/store";
import { BLANK, TEMPLATES } from "@/lib/workshop/templates";
import { MAX_CREATIONS, MAX_TITLE, type Creation, type SharedBoard } from "@/lib/workshop/types";
import { BoardStudio } from "./BoardStudio";
import { goToHash, useHash } from "./useHash";

const BAR_BUTTON = "flex h-9 items-center gap-1.5 rounded-md border border-line-hover px-3 text-[13px] font-medium whitespace-nowrap hover:border-muted";
const DELETE = "delete-board";

function Shell({ bar, code, children }: { bar: React.ReactNode; code?: string; children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2">
        <button type="button" aria-label="Back to your boards" onClick={() => goToHash("")} className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        {bar}
        <Assistant code={code} />
        <ThemeToggle />
      </header>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}

function open(board: SharedBoard, from: string | null) {
  if (workshopFull()) return;
  const { title, code, parts } = board;
  goToHash(`b=${addCreation({ title, code, parts }, from)}`);
}

function Editor({ creation }: { creation: Creation }) {
  const [note, setNote] = useState("");
  const { id, title, code, parts } = creation;

  const change = (next: Partial<SharedBoard>) => setNote(updateCreation(id, next) ? "" : "This browser is not saving. Copy a link to keep your work.");

  async function share() {
    const link = `${window.location.origin}/build#s=${await pack({ title, code, parts })}`;
    try {
      await navigator.clipboard.writeText(link);
      setNote("Link copied. The whole board is inside it.");
    } catch {
      setNote(link);
    }
  }

  return (
    <Shell
      code={code}
      bar={
        <>
          <input
            value={title}
            maxLength={MAX_TITLE}
            aria-label="Board name"
            onChange={(event) => change({ title: event.target.value })}
            className="h-9 min-w-24 flex-1 rounded-md border border-transparent bg-transparent px-2 text-[15px] font-semibold hover:border-line-hover focus:border-input"
          />
          <button type="button" onClick={share} className={BAR_BUTTON}>
            <Link2 className="size-4" aria-hidden />
            <span className="max-sm:sr-only">Share</span>
          </button>
          <button type="button" popoverTarget={DELETE} aria-label="Delete board" className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
            <Trash2 className="size-4" aria-hidden />
          </button>
        </>
      }
    >
      <p role="status" className={`max-h-16 overflow-y-auto text-[13px] break-all ${note ? "border-b border-line bg-elevated px-4 py-2" : ""}`}>
        {note}
      </p>
      <BoardStudio board={creation} onChange={change} />
      <ConfirmPopover
        id={DELETE}
        title="Delete this board?"
        message="It is only saved in this browser, so it can’t be brought back."
        action="Delete"
        onConfirm={() => {
          removeCreation(id);
          goToHash("");
        }}
        className="top-16 right-4"
      />
    </Shell>
  );
}

function SharedView({ packed }: { packed: string }) {
  const [board, setBoard] = useState<SharedBoard | null | undefined>(undefined);
  useEffect(() => {
    let current = true;
    unpack(packed).then((value) => current && setBoard(cleanBoard(value)));
    return () => {
      current = false;
    };
  }, [packed]);

  if (board === undefined) return <p className="py-16 text-center text-[13px] text-muted">Opening the board…</p>;
  if (board === null) {
    return (
      <Shell bar={<h1 className="flex-1 text-[15px] font-semibold">Shared board</h1>}>
        <p className="px-4 py-16 text-center text-[15px]">This link is damaged or incomplete. Ask for it again.</p>
      </Shell>
    );
  }
  return (
    <Shell
      code={board.code}
      bar={
        <>
          <div className="min-w-24 flex-1 px-2">
            <h1 className="truncate text-[15px] font-semibold">{board.title}</h1>
            <p className="text-xs text-muted">By a learner, not checked by us. Keep a copy to save changes</p>
          </div>
          <button type="button" onClick={() => open(board, "a shared link")} className={BAR_BUTTON}>
            <Copy className="size-4" aria-hidden />
            Keep a copy
          </button>
        </>
      }
    >
      <BoardStudio board={board} onChange={(change) => setBoard({ ...board, ...change })} />
    </Shell>
  );
}

function Home({ creations, missing }: { creations: Creation[]; missing: boolean }) {
  const full = creations.length >= MAX_CREATIONS;
  return (
    <div className="min-h-dvh">
      <SiteHeader narrow />
      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Build</h1>
        <p className="mt-1 text-[15px] leading-[22px] text-muted">A simulated Arduino that is all yours. Wire it, program it, share it with a link.</p>
        {missing && <p role="status" className="mt-4 rounded-lg border border-warning bg-panel px-4 py-3 text-[13px]">That board is not in this browser.</p>}
        <button
          type="button"
          disabled={full}
          onClick={() => open(BLANK, null)}
          className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas enabled:hover:bg-copper-hover disabled:opacity-60"
        >
          <Plus className="size-4" aria-hidden />
          New board
        </button>
        {full && <p className="mt-2 text-[13px] text-muted">You have {MAX_CREATIONS} boards, which is the most this browser keeps. Delete one to make room.</p>}

        {creations.length > 0 && (
          <section aria-labelledby="yours" className="mt-8">
            <h2 id="yours" className="text-[15px] font-semibold">
              Your boards
            </h2>
            <ul className="mt-2 border-t border-line-hover">
              {creations.map((creation) => (
                <li key={creation.id} className="border-b border-line">
                  <a href={`#b=${creation.id}`} className="flex min-h-12 items-center justify-between gap-3 px-2 py-2.5 hover:bg-panel">
                    <span className="truncate text-[15px] font-medium">{creation.title || "Untitled board"}</span>
                    <span className="shrink-0 text-xs text-muted tabular-nums">{creation.updatedAt.slice(0, 10)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="ideas" className="mt-8">
          <h2 id="ideas" className="text-[15px] font-semibold">
            Start from something that works
          </h2>
          <ul className="mt-2 border-t border-line-hover">
            {TEMPLATES.map((template) => (
              <li key={template.id} className="border-b border-line">
                <button type="button" disabled={full} onClick={() => open(template, template.title)} className="block w-full px-2 py-3 text-left enabled:hover:bg-panel">
                  <span className="block text-[15px] leading-5 font-medium">{template.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-muted">{template.about}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

export function Workshop() {
  const hash = useHash();
  const { hydrated, creations } = useWorkshop();
  if (hash?.startsWith("s=")) return <SharedView key={hash} packed={hash.slice(2)} />;
  if (!hydrated || hash === null) return <p className="py-16 text-center text-[13px] text-muted">Opening the workshop…</p>;
  const id = hash.startsWith("b=") ? hash.slice(2) : null;
  const creation = creations.find((item) => item.id === id);
  return creation ? <Editor key={creation.id} creation={creation} /> : <Home creations={creations} missing={id !== null} />;
}
