"use client";

import { FileCode } from "lucide-react";
import { Fragment, useRef, useState, type KeyboardEvent } from "react";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { PatchDiagnostics } from "@/components/lab/PatchDiagnostics";
import { PatchDiff } from "@/components/lab/PatchDiff";
import { useLab } from "@/context/LabContext";
import { MAX_CODE_CHARS } from "@/lib/engine/verifier";
import { highlightLine, type Token } from "@/lib/highlight";

const INDENT = "  ";
const RESET_CODE_POPOVER = "reset-code-confirm";

const TOKEN_STYLE: Record<NonNullable<Token["kind"]>, string> = {
  comment: "text-muted",
  string: "text-gold",
  keyword: "font-semibold",
};

/** The textarea and the highlight layer must share these exactly to stay aligned. */
const CODE_TEXT = "py-3 pr-6 pl-3 font-mono text-[13px] leading-5 whitespace-pre [tab-size:2]";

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
  const { lab, state, setCode, deployPatch } = useLab();
  const { file, starter } = lab.patch;
  // Escape arms a normal Tab so keyboard users can leave the editor.
  const releaseTab = useRef(false);
  const [showDiff, setShowDiff] = useState(false);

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
    setCode(event.currentTarget.value);
  }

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
      {/* Left scroll padding keeps the caret clear of the sticky line numbers (w-10). */}
      <div hidden={showDiff} className="peer min-h-40 flex-1 scroll-pl-10 overflow-auto bg-terminal focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-copper">
        <div className="flex min-h-full w-max min-w-full">
          <div
            aria-hidden
            className="sticky left-0 z-10 w-10 shrink-0 bg-terminal py-3 pr-2 text-right font-mono text-[13px] leading-5 text-muted tabular-nums select-none"
          >
            {lines.map((_, index) => (
              <div key={index}>{index + 1}</div>
            ))}
          </div>
          <div className="relative flex-1">
            <pre aria-hidden className={CODE_TEXT}>
              {lines.map((line, index) => (
                <Fragment key={index}>
                  {highlightLine(line, file).map((token, i) => (
                    <span key={i} className={token.kind && TOKEN_STYLE[token.kind]}>
                      {token.text}
                    </span>
                  ))}
                  {"\n"}
                </Fragment>
              ))}
            </pre>
            <textarea
              aria-label={`Edit ${file}`}
              aria-describedby="editor-help"
              value={state.patchCode}
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={onKeyDown}
              spellCheck={false}
            maxLength={MAX_CODE_CHARS}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="off"
              className={`${CODE_TEXT} absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-fg`}
            />
          </div>
        </div>
      </div>
      <p id="editor-help" className="sr-only peer-focus-within:not-sr-only peer-focus-within:px-3 peer-focus-within:py-1 peer-focus-within:text-xs peer-focus-within:text-muted">
        Tab indents. Press Escape, then Tab, to move focus out of the editor.
      </p>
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
