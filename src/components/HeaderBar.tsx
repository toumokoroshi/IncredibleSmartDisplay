import { House, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import { formatHeaderDateLabel, formatTimeLabel } from "../utils/date";
import { useNow } from "../hooks/useNow";
import type { HeaderStatus } from "../types/dashboard";

// Header of the detail screens. The home screen uses HomeHeader.
export function HeaderBar({
  locationName,
  onHomeClick,
  onRefreshClick,
  status,
}: {
  locationName?: string;
  onHomeClick: () => void;
  onRefreshClick: () => void;
  status: HeaderStatus;
}) {
  const now = useNow();
  const syncLabel = status.lastSyncedAt ? `更新 ${formatTimeLabel(new Date(status.lastSyncedAt))}` : "更新待ち";

  return (
    <header className="dashboard-header rounded-[var(--radius-card)] bg-surface px-6 py-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="app-clock leading-none text-ink">{formatTimeLabel(now)}</p>
          <p className="mt-2 text-sm font-semibold tracking-[0.04em] text-ink-muted">{formatHeaderDateLabel(now)} · {locationName ?? "Tokyo"}</p>
        </div>
        <div className="status-grid flex flex-wrap items-start justify-end gap-2 text-right text-sm text-ink">
          <button
            type="button"
            className="home-command min-h-11 min-w-14 rounded-full bg-control px-4 py-2 text-ink-soft"
            onClick={onHomeClick}
            aria-label="ホーム"
          >
            <House aria-hidden="true" className="inline-block align-[-0.2em]" size={20} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="home-command min-h-11 min-w-14 rounded-full bg-control px-4 py-2 text-ink-soft"
            onClick={onRefreshClick}
            aria-label="更新"
          >
            <RefreshCw aria-hidden="true" className="inline-block align-[-0.2em]" size={20} strokeWidth={1.8} />
          </button>
          <QuietStatusPill>{syncLabel}</QuietStatusPill>
          <QuietStatusPill tone={status.online ? "ok" : "warn"}>{status.online ? "オンライン" : "オフライン"}</QuietStatusPill>
          {status.refreshingCount > 0 ? <QuietStatusPill>同期中 {status.refreshingCount}</QuietStatusPill> : null}
          {status.errorCount > 0 ? <QuietStatusPill tone="warn">エラー {status.errorCount}</QuietStatusPill> : null}
          {status.staleCount > 0 ? <QuietStatusPill tone="warn">更新遅延 {status.staleCount}</QuietStatusPill> : null}
        </div>
      </div>
    </header>
  );
}

function QuietStatusPill({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "ok" | "warn" }) {
  const toneClass = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : "text-ink-soft";

  return (
    <div className={`inline-flex min-h-9 items-center rounded-full bg-surface-sunken px-3 py-1 text-base font-semibold ${toneClass}`}>
      {children}
    </div>
  );
}
