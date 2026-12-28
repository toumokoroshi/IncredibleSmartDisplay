import { useNow } from "../hooks/useNow";
import type { HeaderStatus } from "../types/dashboard";
import { formatHeaderDateLabel, formatTimeLabel } from "../utils/date";
import { RefreshButton, TroubleStatus } from "./HeaderParts";

export function HomeHeader({ onRefreshClick, status }: { onRefreshClick: () => void; status: HeaderStatus }) {
  const now = useNow();

  return (
    <header className="home-header">
      <div className="home-clock">
        <p className="home-clock-time">{formatTimeLabel(now)}</p>
        <div className="mt-[26px] flex items-center gap-6">
          <p className="whitespace-nowrap text-[36px] leading-[1.25] text-ink-soft">{formatHeaderDateLabel(now)}</p>
          <TroubleStatus status={status} />
        </div>
      </div>
      <RefreshButton onClick={onRefreshClick} />
    </header>
  );
}
