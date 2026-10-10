import { House, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import { formatHeaderDateLabel, formatTimeLabel } from "../utils/date";
import { useNow } from "../hooks/useNow";
import type { HeaderStatus } from "../types/dashboard";

export function HeaderBar({
  isDetailMode,
  locationName,
  onHomeClick,
  onRefreshClick,
  status,
}: {
  isDetailMode: boolean;
  locationName?: string;
  onHomeClick: () => void;
  onRefreshClick: () => void;
  status: HeaderStatus;
}) {
  const now = useNow();
  const syncLabel = status.lastSyncedAt ? `更新 ${formatTimeLabel(new Date(status.lastSyncedAt))}` : "更新待ち";

  return (
    <header className="dashboard-header col-span-2 rounded-[var(--radius-card)] border border-[color:var(--panel-stroke)] bg-[var(--header-bg)] px-6 py-3 shadow-[var(--panel-shadow)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="app-clock text-[48px] font-semibold leading-none text-ink">{formatTimeLabel(now)}</p>
          <p className="mt-2 text-sm font-semibold tracking-[0.04em] text-ink-muted">{formatHeaderDateLabel(now)} · {locationName ?? "Tokyo"}</p>
        </div>
        <div className="status-grid flex flex-wrap items-start justify-end gap-2 text-right text-sm text-ink">
          {isDetailMode ? (
            <button
              type="button"
              className="home-command min-h-11 rounded-[calc(var(--radius-card)-10px)] border border-[color:var(--panel-stroke)] bg-control px-4 py-2 text-sm font-semibold text-ink"
              onClick={onHomeClick}
              aria-label="ホーム"
            >
              <House aria-hidden="true" className="inline-block align-[-0.2em]" size={20} strokeWidth={1.8} />
            </button>
          ) : null}
          <button
            type="button"
            className="home-command min-h-11 rounded-[calc(var(--radius-card)-10px)] border border-[color:var(--panel-stroke)] bg-control px-4 py-2 text-sm font-semibold text-ink"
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
    <div className={`status-pill inline-flex min-h-9 items-center rounded-full border border-[color:var(--panel-stroke)] bg-control/60 px-3 py-1 text-base font-semibold ${toneClass}`}>
      {children}
    </div>
  );
}
