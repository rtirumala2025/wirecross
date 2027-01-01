"use client";

import { Fragment, useRef, type KeyboardEvent } from "react";
import { MAX_CODE_CHARS } from "@/lib/engine/verifier";
import { highlightLine, type Token } from "@/lib/highlight";

const INDENT = "  ";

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

/** A plain textarea over a highlighted copy of its text, with line numbers. */
export function CodeEditor({
  file,
  code,
  onChange,
  errorLine,
  hidden = false,
}: {
  file: string;
  code: string;
  /** Left out, the code can be read and copied but not changed. */
  onChange?: (code: string) => void;
  /** One-based line to mark in the margin. */
  errorLine?: number;
  hidden?: boolean;
}) {
  // Escape arms a normal Tab so keyboard users can leave the editor.
  const releaseTab = useRef(false);
  const lines = code.split("\n");

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      releaseTab.current = true;
      return;
    }
    if (event.key === "Shift") return;
    const release = releaseTab.current;
    releaseTab.current = false;
    if (!onChange || event.key !== "Tab" || release || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    applyTab(event.currentTarget, event.shiftKey);
    onChange(event.currentTarget.value);
  }

  return (
    <>
      {/* Left scroll padding keeps the caret clear of the sticky line numbers (w-10). */}
      <div hidden={hidden} className="peer min-h-40 flex-1 scroll-pl-10 overflow-auto bg-terminal focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-copper">
        <div className="flex min-h-full w-max min-w-full">
          <div
            aria-hidden
            className="sticky left-0 z-10 w-10 shrink-0 bg-terminal py-3 pr-2 text-right font-mono text-[13px] leading-5 text-muted tabular-nums select-none"
          >
            {lines.map((_, index) => (
              <div key={index} className={index + 1 === errorLine ? "border-l-2 border-warning text-warning" : undefined}>
                {index + 1}
              </div>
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
              aria-label={onChange ? `Edit ${file}` : file}
              aria-describedby={onChange && "editor-help"}
              readOnly={!onChange}
              value={code}
              onChange={(event) => onChange?.(event.target.value)}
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
      {onChange && <p id="editor-help" className="sr-only peer-focus-within:not-sr-only peer-focus-within:px-3 peer-focus-within:py-1 peer-focus-within:text-xs peer-focus-within:text-muted">
        Tab indents. Press Escape, then Tab, to move focus out of the editor.
      </p>}
    </>
  );
}
