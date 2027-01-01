import { Check, TriangleAlert, Unlock, ShieldCheck, X } from "lucide-react";
import type { AttackResult, CheckResult } from "@/lib/projects/types";

const SEVERITY = { info: "", warn: "text-warning", alert: "text-vulnerable", secure: "text-hardened" } as const;

export function CheckList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line-hover bg-panel">
      {checks.map(({ label, passed, detail }) => (
        <li key={label} className="flex gap-2.5 px-3 py-2.5 text-[13px] leading-5">
          {passed ? <Check className="mt-0.5 size-4 shrink-0 text-hardened" aria-label="Passed" /> : <X className="mt-0.5 size-4 shrink-0 text-warning" aria-label="Not yet" />}
          <span>
            <span className="font-medium">{label}</span>
            {detail && <span className="block text-muted">{detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function AttackLog({ attack }: { attack: AttackResult }) {
  const Icon = attack.broken ? Unlock : ShieldCheck;
  return (
    <div className={`overflow-hidden rounded-lg border ${attack.broken ? "border-vulnerable" : "border-hardened"}`}>
      <p className={`flex items-center gap-2 border-b border-line bg-panel px-3 py-2 text-[13px] font-semibold ${attack.broken ? "text-vulnerable" : "text-hardened"}`}>
        <Icon className="size-4" aria-hidden />
        {attack.broken ? "The attack worked" : "The attack failed"}
      </p>
      <div className="bg-terminal px-3 py-2 font-mono text-[13px] leading-5">
        {attack.lines.map(([direction, text, severity = "info"], index) => (
          <p key={index} className={`flex gap-2 break-words ${SEVERITY[severity]}`}>
            <span className="w-7 shrink-0 text-muted">{direction === "SYS" ? "" : direction}</span>
            <span className="min-w-0">{text}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

export function Problem({ message, line }: { message: string; line?: number }) {
  return (
    <p className="flex gap-2 rounded-lg border border-warning bg-panel px-3 py-2.5 text-[13px] leading-5">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>
        {line !== undefined && <span className="font-semibold">Line {line}. </span>}
        {message}
      </span>
    </p>
  );
}
