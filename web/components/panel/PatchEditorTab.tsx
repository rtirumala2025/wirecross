"use client";

import { FileCode } from "lucide-react";
import { Fragment, useRef, type KeyboardEvent } from "react";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { useLab } from "@/context/LabContext";
import { highlightLine, type Token } from "@/lib/highlight";
import type { PatchFeedback } from "@/lib/types";

const INDENT = "  ";
const RESET_CODE_POPOVER = "reset-code-confirm";

const TOKEN_STYLE: Record<NonNullable<Token["kind"]>, string> = {
  comment: "text-muted",
  string: "text-gold",
  keyword: "font-semibold",
};

/** The textarea and the highlight layer must share these exactly to stay aligned. */
const CODE_TEXT = "py-3 pr-6 pl-3 font-mono text-[13px] leading-5 whitespace-pre [tab-size:2]";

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

  const lines = state.patchCode.split("\n");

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
      <div className="flex shrink-0 items-center gap-2 border-y border-line px-3 py-2 font-mono text-xs">
        <FileCode className="size-3.5 text-muted" aria-hidden />
        <span className="truncate">{scenario.targetFile}</span>
      </div>
      {/* Left scroll padding keeps the caret clear of the sticky line numbers (w-10). */}
      <div className="min-h-0 flex-1 scroll-pl-10 overflow-auto bg-terminal">
        <div className="flex min-h-full w-max min-w-full">
          <div
            aria-hidden
            className="sticky left-0 z-10 w-10 shrink-0 bg-terminal py-3 pr-2 text-right font-mono text-[13px] leading-5 text-subtle tabular-nums select-none"
          >
            {lines.map((_, index) => (
              <div key={index}>{index + 1}</div>
            ))}
          </div>
          <div className="relative flex-1">
            <pre aria-hidden className={CODE_TEXT}>
              {lines.map((line, index) => (
                <Fragment key={index}>
                  {highlightLine(line, scenario.targetFile).map((token, i) => (
                    <span key={i} className={token.kind && TOKEN_STYLE[token.kind]}>
                      {token.text}
                    </span>
                  ))}
                  {"\n"}
                </Fragment>
              ))}
            </pre>
            <textarea
              aria-label={`Edit ${scenario.targetFile}`}
              aria-describedby="editor-help"
              value={state.patchCode}
              onChange={(event) =>
                dispatch({ type: "SET_PATCH_CODE", code: event.target.value })
              }
              onKeyDown={onKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="off"
              className={`${CODE_TEXT} absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-fg`}
            />
          </div>
        </div>
      </div>
      <p id="editor-help" className="sr-only">
        Tab indents. Press Escape, then Tab, to move focus out of the editor.
      </p>
      <div aria-live="polite" className="shrink-0">
        {state.patchFeedback && (
          <p className={`mx-3 mt-2 rounded-md border px-3 py-2 text-[13px] ${TONE[state.patchFeedback.tone]}`}>
            {state.patchFeedback.message}
          </p>
        )}
      </div>
      <div className="sticky bottom-0 flex shrink-0 justify-end gap-2 border-t border-line bg-panel p-3">
        <button
          type="button"
          // Ask first only when there is code to lose.
          popoverTarget={
            state.patchCode === scenario.defaultPatchCode ? undefined : RESET_CODE_POPOVER
          }
          className="rounded-lg px-3 py-2 text-[13px] font-medium text-muted hover:bg-elevated hover:text-fg"
        >
          Reset Code
        </button>
        <ConfirmPopover
          id={RESET_CODE_POPOVER}
          title="Reset the code?"
          message="Your changes to this file will be lost."
          onConfirm={() => dispatch({ type: "RESET_PATCH_CODE" })}
          className="right-3 bottom-24"
        />
        <button
          type="button"
          onClick={deployPatch}
          disabled={scenario.comingSoon}
          className="rounded-lg bg-copper px-3 py-2 whitespace-nowrap text-[13px] font-semibold text-canvas hover:opacity-90 disabled:opacity-40"
        >
          Deploy Patch &amp; Verify
        </button>
      </div>
    </div>
  );
}
