import { diffLines, type DiffLine } from "@/lib/diff";

const MARK: Record<DiffLine["kind"], { sign: string; row: string; label: string }> = {
  same: { sign: " ", row: "border-transparent text-muted", label: "" },
  added: { sign: "+", row: "border-copper bg-elevated", label: "Added: " },
  removed: { sign: "-", row: "border-line-hover text-subtle line-through", label: "Removed: " },
};

export function PatchDiff({ starter, code }: { starter: string; code: string }) {
  const lines = diffLines(starter, code);
  return (
    <div role="region" aria-label="Changes since the starter code" tabIndex={0} className="min-h-40 flex-1 overflow-auto bg-terminal py-3">
      {code === starter ? (
        <p className="px-3 text-[13px] text-muted">No changes yet. This is the starter code.</p>
      ) : (
        <pre className="w-max min-w-full font-mono text-[13px] leading-5 [tab-size:2]">
          {lines.map((line, index) => (
            <div key={index} className={`flex border-l-2 pr-6 ${MARK[line.kind].row}`}>
              <span aria-hidden className="w-7 shrink-0 text-center select-none">
                {MARK[line.kind].sign}
              </span>
              <span className="sr-only">{MARK[line.kind].label}</span>
              <span>{line.text || " "}</span>
            </div>
          ))}
        </pre>
      )}
    </div>
  );
}
