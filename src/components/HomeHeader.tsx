import { RefreshCw, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { useNow } from "../hooks/useNow";
import type { HeaderStatus } from "../types/dashboard";
import { formatHeaderDateLabel, formatTimeLabel } from "../utils/date";

export function HomeHeader({ onRefreshClick, status }: { onRefreshClick: () => void; status: HeaderStatus }) {
  const now = useNow();
  const [refreshTurns, setRefreshTurns] = useState(0);

  return (
    <header className="home-header">
      <div className="home-clock">
        <p className="home-figure">{formatTimeLabel(now)}</p>
        <div className="mt-[26px] flex items-center gap-6">
          <p className="whitespace-nowrap text-[36px] leading-[1.25] text-ink-soft">{formatHeaderDateLabel(now)}</p>
          <HomeTrouble status={status} />
        </div>
      </div>
      <button
        type="button"
        className="home-command grid h-12 w-12 place-items-center rounded-full bg-control text-ink-soft"
        onClick={() => {
          setRefreshTurns((turns) => turns + 1);
          onRefreshClick();
        }}
        aria-label="更新"
      >
        {/* One turn per tap: the refresh itself is silent when nothing changed. */}
        <RefreshCw aria-hidden="true" className="transition-transform duration-700" size={24} strokeWidth={1.9} style={{ transform: `rotate(${refreshTurns * 360}deg)` }} />
      </button>
    </header>
  );
}

// Stays silent while everything is up to date. Each card shows its own trouble; this only says that there is some.
function HomeTrouble({ status }: { status: HeaderStatus }) {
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
