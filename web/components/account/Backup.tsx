"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { currentDraft, saveDraft } from "@/lib/challenges/draft";
import { MAX_BACKUP_BYTES, mergeProgress, readBackup, writeBackup } from "@/lib/storage/backup";
import { hydrateProgress, localDay, updateProgress } from "@/lib/storage/progress-store";
import { restoreCreations, savedCreations } from "@/lib/workshop/store";

const BUTTON = "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line-hover px-4 text-[13px] font-semibold hover:border-muted";

function download() {
  const text = writeBackup({ progress: hydrateProgress(), boards: savedCreations(), challengeDraft: currentDraft() });
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `wirecross-${localDay()}.json`;
  link.click();
  // Some browsers read the address only after the click returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function restore(file: File): Promise<string> {
  const backup = file.size <= MAX_BACKUP_BYTES ? readBackup(await file.text()) : null;
  if (!backup) return "That is not a WireCross backup. Nothing was changed.";
  const kept = updateProgress((mine) => mergeProgress(mine, backup.progress));
  const { stored, left } = restoreCreations(backup.boards);
  if (backup.challengeDraft && !currentDraft()) saveDraft(backup.challengeDraft);
  if (!kept || !stored) return "This browser is out of space, so some of it may be gone after you close the page.";
  if (left > 0) return `Done, except for ${left} ${left === 1 ? "board" : "boards"}. The workshop is full: delete some, then open the file again.`;
  return "Done. Your backup was added to what was already here.";
}

/** Saves everything kept in this browser to a file, and adds such a file back. */
export function Backup() {
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  return (
    <section id="backup" aria-labelledby="backup-title" className="mt-4 scroll-mt-20 rounded-lg border border-line bg-panel p-4">
      <h2 id="backup-title" className="text-[15px] font-semibold">
        Back up or move your progress
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-muted">
        Your path, streak, reviews, projects and boards live in this browser, with or without an account. Save them to a file, then open the file in another browser.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            download();
            setNote("Saved to your downloads.");
          }}
          className={BUTTON}
        >
          <Download className="size-4" aria-hidden />
          Save a backup
        </button>
        <button type="button" onClick={() => picker.current?.click()} className={BUTTON}>
          <Upload className="size-4" aria-hidden />
          Open a backup
        </button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          aria-label="Backup file"
          hidden
          onChange={async (event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            if (!file) return;
            setNote(await restore(file).catch(() => "This file could not be read. Nothing was changed."));
            // So that the same file can be picked again.
            input.value = "";
          }}
        />
      </div>
      <p role="status" className="mt-2 text-[13px] empty:hidden">
        {note}
      </p>
    </section>
  );
}
