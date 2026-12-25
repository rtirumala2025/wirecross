"use client";

import { Check, X } from "lucide-react";
import { useLab } from "@/context/LabContext";

/** Deploy results, one security property at a time. */
export function PatchDiagnostics() {
  const { state } = useLab();
  const { verification, notice } = state;

  return (
    <div aria-live="polite" className="max-h-[45%] shrink-0 overflow-y-auto">
      {notice && (
        <p className="mx-3 my-2 rounded-md border border-warning px-3 py-2 text-[13px] text-warning">{notice.message}</p>
      )}
      {verification && (
        <section
          aria-label="Patch diagnostics"
          className={`mx-3 my-2 rounded-md border px-3 py-2 ${verification.passed ? "border-hardened" : "border-vulnerable"}`}
        >
          <p className={`text-[13px] font-semibold ${verification.passed ? "text-hardened" : "text-vulnerable"}`}>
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
        </section>
      )}
    </div>
  );
}
