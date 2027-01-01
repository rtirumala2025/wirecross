"use client";

import { useRef } from "react";

interface ConfirmPopoverProps {
  id: string;
  title: string;
  message: string;
  onConfirm: () => void;
  /** What the confirming button says. */
  action?: string;
  /** Where the popover sits on screen. */
  className: string;
}

/** Asks before discarding work. Open it with `showPopover()` or `popoverTarget`. */
export function ConfirmPopover({ id, title, message, onConfirm, action = "Reset", className }: ConfirmPopoverProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <div
      id={id}
      popover="auto"
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      onToggle={(event) => {
        if (event.newState === "open") cancel.current?.focus();
      }}
      className={`fixed inset-auto m-0 w-64 rounded-lg border border-line-hover bg-elevated p-3 text-fg ${className}`}
    >
      <p id={`${id}-title`} className="text-[13px] font-semibold">
        {title}
      </p>
      <p className="mt-1 text-[13px] text-muted">{message}</p>
      <div className="mt-3 flex justify-end gap-2">
        <button
          ref={cancel}
          type="button"
          popoverTarget={id}
          popoverTargetAction="hide"
          className="rounded-md px-3 py-1.5 text-[13px] font-medium text-muted hover:text-fg"
        >
          Cancel
        </button>
        <button
          type="button"
          popoverTarget={id}
          popoverTargetAction="hide"
          onClick={onConfirm}
          className="rounded-md border border-line-hover px-3 py-1.5 text-[13px] font-semibold hover:border-muted"
        >
          {action}
        </button>
      </div>
    </div>
  );
}
