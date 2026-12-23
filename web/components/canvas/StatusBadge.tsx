import type { SecurityStatus } from "@/lib/types";
import { STATUS_STYLES } from "./status";

export function StatusBadge({ status }: { status: SecurityStatus }) {
  const { label, icon: Icon, text } = STATUS_STYLES[status];
  return (
    <span className={`flex items-center gap-1 text-xs font-medium ${text}`}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
