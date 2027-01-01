"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { focusWhenShown } from "./focus";
import { useLab } from "@/context/LabContext";
import { KIND } from "@/components/path/kinds";
import { nextStep } from "@/lib/path/steps";
import { useProgress } from "@/lib/storage/progress-store";

/** Deploy results, one security property at a time. */
export function PatchDiagnostics() {
  const { state, record, dispatch } = useLab();
  const { verification, notice } = state;
  const { progress } = useProgress();
  const next = verification?.passed ? nextStep(progress, false) : undefined;

  function showDebrief() {
    dispatch({ type: "SET_TAB", tab: "brief" });
    focusWhenShown("debrief-title");
  }

  return (
    <div aria-live="polite" className="max-h-[45%] shrink-0 overflow-y-auto">
      {notice && (
        <p className="mx-3 my-2 rounded-md border border-warning px-3 py-2 text-[13px] text-warning">{notice.message}</p>
      )}
      {verification && (
        <section
          id="patch-diagnostics"
          tabIndex={-1}
          aria-label="Patch diagnostics"
          className={`mx-3 my-2 rounded-md border px-3 py-2 ${verification.passed ? "border-hardened" : "border-vulnerable"}`}
        >
          {/* Keyed so a repeat of the same result is announced again. */}
          <p key={record?.attempts} className={`text-[13px] font-semibold ${verification.passed ? "text-hardened" : "text-vulnerable"}`}>
            {verification.message}
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {verification.checks.map((check) => {
              const Icon = check.passed ? Check : X;
              const tone = check.passed ? "text-hardened" : "text-vulnerable";
              return (
                <li key={check.id} className="flex gap-2 text-[13px]">
                  <Icon className={`mt-0.5 size-3.5 shrink-0 ${tone}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="flex justify-between gap-2">
                      <span>{check.label}</span>
                      <span className={`font-mono text-xs font-semibold ${tone}`}>{check.passed ? "PASS" : "FAIL"}</span>
                    </p>
                    {check.detail && <p className="text-muted">{check.detail}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          {verification.passed && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={showDebrief} className="min-h-9 flex-1 rounded-lg bg-copper px-3 text-[13px] font-semibold text-canvas hover:bg-copper-hover">
                View debrief
              </button>
              <Link
                href={next?.href ?? "/path"}
                className="flex min-h-9 flex-1 items-center justify-center rounded-lg border border-line-hover px-3 text-[13px] font-medium hover:border-muted"
              >
                {next ? `Next ${KIND[next.kind].label.toLowerCase()}` : "Your path"}
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
