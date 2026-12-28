import { House } from "lucide-react";

import { useNow } from "../hooks/useNow";
import type { HeaderStatus } from "../types/dashboard";
import { formatHeaderDateLabel, formatTimeLabel } from "../utils/date";
import { RefreshButton, TroubleStatus } from "./HeaderParts";

// Header of the detail screens. The home screen uses HomeHeader. The photo detail rearranges it in index.css.
export function HeaderBar({ onHomeClick, onRefreshClick, status }: { onHomeClick: () => void; onRefreshClick: () => void; status: HeaderStatus }) {
  const now = useNow();

  return (
    <header className="detail-header">
      <button type="button" className="home-command grid h-16 w-16 shrink-0 place-items-center rounded-full bg-control text-ink-soft" onClick={onHomeClick} aria-label="ホーム">
        <House aria-hidden="true" size={32} strokeWidth={1.9} />
      </button>
      <div className="detail-clock">
        <p className="detail-clock-time">{formatTimeLabel(now)}</p>
        <p className="detail-clock-date">{formatHeaderDateLabel(now)}</p>
      </div>
      <div className="detail-header-end">
        <TroubleStatus status={status} />
        <RefreshButton onClick={onRefreshClick} />
      </div>
    </header>
  );
}
