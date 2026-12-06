import React from "react";
import { STATUS_META } from "@/lib/constants";
import type { ThresholdStatus } from "@/types/domain";

interface StatusBadgeProps {
  status: ThresholdStatus;
  rate?: number | null;
  compact?: boolean;
  customLabel?: string;
}

export function StatusBadge({
  status,
  rate,
  compact = false,
  customLabel,
}: StatusBadgeProps) {
  const meta = STATUS_META[status];
  const displayText =
    customLabel ??
    (rate !== undefined && rate !== null
      ? compact
        ? `%${rate}`
        : `%${rate} · ${meta.label}`
      : compact
        ? "Veri Yok"
        : meta.label);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {displayText}
    </span>
  );
}
