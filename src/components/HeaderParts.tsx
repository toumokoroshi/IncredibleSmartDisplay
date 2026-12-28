import { RefreshCw, TriangleAlert } from "lucide-react";
import { useState } from "react";

import type { HeaderStatus } from "../types/dashboard";
import { formatTimeLabel } from "../utils/date";

export function RefreshButton({ onClick }: { onClick: () => void }) {
  const [turns, setTurns] = useState(0);

  return (
    <button
      type="button"
      className="home-command header-refresh grid h-12 w-12 shrink-0 place-items-center rounded-full bg-control text-ink-soft"
      onClick={() => {
        setTurns((value) => value + 1);
        onClick();
      }}
      aria-label="更新"
    >
      {/* One turn per tap: the refresh itself is silent when nothing changed. */}
      <RefreshCw aria-hidden="true" className="transition-transform duration-700" size={24} strokeWidth={1.9} style={{ transform: `rotate(${turns * 360}deg)` }} />
    </button>
  );
}

// Stays silent while everything is up to date. Each card shows its own trouble; this only says that there is some.
export function TroubleStatus({ status }: { status: HeaderStatus }) {
  const outdatedCount = status.errorCount + status.staleCount;

  if (status.online && outdatedCount === 0) {
    return null;
  }

  return (
    <div role="status" className="flex items-center gap-2 whitespace-nowrap text-[20px] font-medium leading-[1.1] text-warn">
      <TriangleAlert aria-hidden="true" size={32} strokeWidth={1.9} />
      <div>
        <p>{status.online ? `未更新 ${outdatedCount}件` : "オフライン"}</p>
        {/* The latest sync of any widget: true for all of them only when the whole display is offline. */}
        {!status.online && status.lastSyncedAt ? <p>{`最終更新 ${formatTimeLabel(new Date(status.lastSyncedAt))}`}</p> : null}
      </div>
    </div>
  );
}
