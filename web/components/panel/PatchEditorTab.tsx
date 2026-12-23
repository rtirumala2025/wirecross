"use client";

import { FileCode } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { useLab } from "@/context/LabContext";
import type { PatchFeedback } from "@/lib/types";

const INDENT = "  ";

const TONE: Record<PatchFeedback["tone"], string> = {
  info: "border-warning text-warning",
  success: "border-hardened text-hardened",
  failure: "border-vulnerable text-vulnerable",
};

/** Indents or outdents the caret line or selected lines in place. */
function applyTab(area: HTMLTextAreaElement, outdent: boolean) {
  const { selectionStart: start, selectionEnd: end, value } = area;
  if (!outdent && start === end) {
    area.setRangeText(INDENT, start, end, "end");
    return;
  }
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const newline = value.indexOf("\n", end > start ? end - 1 : end);
  const lineEnd = newline === -1 ? value.length : newline;
  const block = value.slice(lineStart, lineEnd);
  const next = outdent ? block.replace(/^ {1,2}/gm, "") : block.replace(/^/gm, INDENT);
  area.setRangeText(next, lineStart, lineEnd, start === end ? "end" : "select");
  if (start === end) {
    const caret = Math.max(lineStart, start - (block.length - next.length));
    area.setSelectionRange(caret, caret);
  }
}

export function PatchEditorTab() {
  const { state, scenario, dispatch, deployPatch } = useLab();
  // Escape arms a normal Tab so keyboard users can leave the editor.
  const releaseTab = useRef(false);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      releaseTab.current = true;
      return;
    }
    if (event.key === "Shift") return;
    const release = releaseTab.current;
    releaseTab.current = false;
    if (event.key !== "Tab" || release || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    applyTab(event.currentTarget, event.shiftKey);
    dispatch({ type: "SET_PATCH_CODE", code: event.currentTarget.value });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2 font-mono text-xs">
        <FileCode className="size-3.5 text-muted" aria-hidden />
        <span className="truncate">{scenario.targetFile}</span>
      </div>
      <textarea
        aria-label={`Edit ${scenario.targetFile}`}
        aria-describedby="editor-help"
        value={state.patchCode}
        onChange={(event) => dispatch({ type: "SET_PATCH_CODE", code: event.target.value })}
        onKeyDown={onKeyDown}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="off"
        className="min-h-0 flex-1 resize-none bg-terminal p-3 font-mono text-xs leading-5 tabular-nums"
      />
      <p id="editor-help" className="sr-only">
        Tab indents. Press Escape, then Tab, to move focus out of the editor.
      </p>
      <div aria-live="polite" className="shrink-0">
        {state.patchFeedback && (
          <p className={`mx-3 mt-2 rounded-md border px-3 py-2 text-xs ${TONE[state.patchFeedback.tone]}`}>
            {state.patchFeedback.message}
          </p>
        )}
      </div>
      <div className="sticky bottom-0 flex shrink-0 justify-end gap-2 border-t border-line bg-panel p-3">
        <button
          type="button"
          onClick={() => dispatch({ type: "RESET_PATCH_CODE" })}
          className="rounded-md px-3 py-1.5 text-xs font-medium text-muted hover:bg-elevated hover:text-fg"
        >
          Reset Code
        </button>
        <button
          type="button"
          onClick={deployPatch}
          className="rounded-md bg-copper px-3 py-1.5 whitespace-nowrap text-xs font-semibold text-canvas hover:opacity-90"
        >
          Deploy Patch &amp; Verify
        </button>
      </div>
    </div>
  );
}
