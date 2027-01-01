"use client";

import { FileCode } from "lucide-react";
import { useState } from "react";
import { CodeEditor } from "@/components/CodeEditor";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { PatchDiagnostics } from "@/components/lab/PatchDiagnostics";
import { PatchDiff } from "@/components/lab/PatchDiff";
import { useLab } from "@/context/LabContext";

const RESET_CODE_POPOVER = "reset-code-confirm";

export function PatchEditorTab() {
  const { lab, state, setCode, deployPatch } = useLab();
  const { file, starter } = lab.patch;
  const [showDiff, setShowDiff] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-y border-line px-3 py-2 font-mono text-xs">
        <FileCode className="size-3.5 text-muted" aria-hidden />
        <span className="truncate">{file}</span>
        <button
          type="button"
          aria-pressed={showDiff}
          onClick={() => setShowDiff(!showDiff)}
          className="ml-auto shrink-0 rounded-md border border-line px-2 py-1 font-sans text-xs font-medium text-muted hover:text-fg aria-pressed:border-copper aria-pressed:text-copper"
        >
          What changed
        </button>
      </div>
      {showDiff && <PatchDiff starter={starter} code={state.patchCode} />}
      <CodeEditor file={file} code={state.patchCode} onChange={setCode} hidden={showDiff} />
      <PatchDiagnostics />
      <div className="sticky bottom-0 flex shrink-0 justify-end gap-2 border-t border-line bg-panel p-3">
        <button
          type="button"
          // Ask first only when there is code to lose.
          popoverTarget={
            state.patchCode === starter ? undefined : RESET_CODE_POPOVER
          }
          className="rounded-lg px-3 py-2 text-[13px] font-medium text-muted hover:bg-elevated hover:text-fg"
        >
          Reset Code
        </button>
        <ConfirmPopover
          id={RESET_CODE_POPOVER}
          title="Reset the code?"
          message="Your changes to this file will be lost."
          onConfirm={() => setCode(starter)}
          className="right-3 bottom-24"
        />
        <button
          type="button"
          onClick={deployPatch}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          title="Ctrl or ⌘ + Enter"
          className="rounded-lg bg-copper px-3 py-2 whitespace-nowrap text-[13px] font-semibold text-canvas hover:bg-copper-hover"
        >
          Deploy Patch &amp; Verify
        </button>
      </div>
    </div>
  );
}
