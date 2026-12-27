import { CircleCheck, CircleQuestionMark, CircleX, Clock } from "lucide-react";

import { MaterialSymbolIcon } from "../../components/MaterialSymbolIcon";
import { StaleBadge } from "../../components/StaleBadge";
import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import { formatDistanceToNowLabel, formatHourMinuteLabel as formatTime } from "../../utils/date";
import {
  getActionSummary,
  getCounts,
  getDetailHeadline,
  getDetailStatusLabel,
  getHomeLines,
  getLineMark,
  getLineTextClass,
  getSeverityClasses,
  getStatusClass,
  getStatusLabel,
  getTrafficSeverity,
} from "./trafficStatusDisplay";
import type { WidgetProps } from "../../types/widget";
import type { TrafficData, TrafficLineData, TrafficSettings } from "./types";

export function TrafficWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<TrafficSettings, TrafficData>) {
  if (!isHighlighted) {
    return <TrafficHome config={config} data={data} error={error} isEmpty={isEmpty} status={status} />;
  }

  const lines = data?.lines.slice(0, config.settings?.maxItems ?? 8) ?? [];

  return (
    <WidgetFrame
      cardClassName="traffic-detail-card"
      error={error}
      hasData={data !== undefined}
      headerExtra={
        <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
          {status === "stale" ? <StaleBadge /> : null}
          {data?.generatedAt || data?.updatedAt ? <span>{formatTime(data.generatedAt ?? data.updatedAt)}</span> : null}
        </div>
      }
      headerRowClassName="flex items-start justify-between gap-3"
      icon={<MaterialSymbolIcon name="train" />}
      isEmpty={isEmpty}
      status={status}
      title={config.title}
    >
      {data ? <TrafficDetail counts={getCounts(lines)} lines={lines} updatedAt={data.updatedAt} /> : null}
    </WidgetFrame>
  );
}

const toneDisplay = {
  normal: { Icon: CircleCheck, iconClass: "text-ok", tileClass: "bg-surface text-ink" },
  delayed: { Icon: Clock, iconClass: "", tileClass: "bg-warn-fill text-on-warn-fill" },
  suspended: { Icon: CircleX, iconClass: "", tileClass: "bg-alert-fill text-on-alert-fill" },
  unknown: { Icon: CircleQuestionMark, iconClass: "", tileClass: "bg-neutral-fill text-on-neutral-fill" },
};

function TrafficHome({ config, data, error, isEmpty, status }: WidgetProps<TrafficSettings, TrafficData>) {
  useNow();
  const lines = getHomeLines(config.settings, data);

  if (status === "loading" || lines.length === 0) {
    return <WidgetFrame error={error} hasData={false} isEmpty={isEmpty} showHeading={false} status={status} title={config.title} />;
  }

  // Old data must not pass for the current state, so its age takes the place of the status.
  const age = status === "stale" && data ? formatDistanceToNowLabel(data.generatedAt ?? data.updatedAt) : undefined;

  return (
    <ul className="traffic-home grid h-full auto-cols-fr grid-flow-col gap-4">
      {lines.map((line) => {
        const mark = getLineMark(line);
        const tone = age === undefined ? line.tone : "unknown";
        const { Icon, iconClass, tileClass } = toneDisplay[tone];

        return (
          <li key={line.id} data-tone={tone} className={`traffic-home-tile flex min-w-0 flex-col justify-between overflow-hidden rounded-[var(--radius-card)] px-[26px] pb-[22px] pt-6 ${tileClass}`}>
            <div className="flex items-center justify-between">
              <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full border-[6px] bg-white text-[23px] font-semibold leading-none text-[#1f1f1f]" style={{ borderColor: mark.color }}>
                {mark.letters}
              </span>
              <Icon aria-hidden="true" className={iconClass} size={52} strokeWidth={1.7} />
            </div>
            <div className="leading-[1.25]">
              <div className={`flex justify-between gap-2 whitespace-nowrap ${tone === "normal" ? "text-ink-soft" : ""}`}>
                <p className="min-w-0 truncate text-[25px]">{line.name}</p>
                {age === undefined ? null : <p className="self-center text-[20px]">{`前回 ${line.status}`}</p>}
              </div>
              <p className={`truncate text-[42px] leading-[1.2] ${tone === "normal" ? "" : "font-medium"}`}>{age ?? line.status}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TrafficDetail({
  counts,
  lines,
  updatedAt,
}: {
  counts: ReturnType<typeof getCounts>;
  lines: TrafficLineData[];
  updatedAt: string;
}) {
  const affectedLines = lines.filter((line) => line.status !== "normal");
  const severity = getTrafficSeverity(counts);
  const severityClasses = getSeverityClasses(severity);
  const impactLines = affectedLines.slice(0, 3);
  const remainingNormal = counts.normal;

  return (
    <div className="widget-detail-root traffic-detail-root mt-4 grid min-h-0 flex-1 grid-rows-[11.5rem_minmax(0,1fr)] gap-3 overflow-hidden">
      <section className="widget-detail-secondary traffic-detail-summary grid min-h-0 grid-cols-[minmax(0,1fr)_minmax(520px,0.88fr)] items-center gap-4 overflow-hidden rounded-lg border border-line bg-surface-sunken px-5 py-4">
        <div className="min-w-0">
          <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-ink-muted">現在の状況</p>
          <p className={`mt-2 truncate text-[2.125rem] font-extrabold leading-tight ${severityClasses.headline}`}>{getDetailHeadline(counts)}</p>
          <p className={`mt-2 grid min-h-10 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 overflow-hidden rounded-lg border bg-surface-raised px-3 py-2 text-[1.0625rem] font-bold leading-tight before:block before:h-full before:min-h-8 before:rounded-full before:content-[''] ${severityClasses.action}`}>
            <span className="truncate">{getActionSummary(counts)}</span>
          </p>
        </div>
        <div className="grid min-w-0 grid-cols-4 gap-2.5">
          <TrafficMetric label="影響" value={`${counts.affected}/${counts.total}`} valueClass={counts.affected > 0 ? severityClasses.metric : "text-ok"} />
          <TrafficMetric label={severity === "unknown" ? "未確認" : "見合わせ"} value={`${severity === "unknown" ? counts.unknown : counts.suspended}/${counts.total}`} valueClass={counts.suspended > 0 ? "text-alert" : severity === "unknown" ? "text-neutral" : "text-ink"} />
          <TrafficMetric label="通常" value={`${counts.normal}/${counts.total}`} valueClass="text-ok" />
          <TrafficMetric label="更新" value={formatTime(updatedAt)} />
        </div>
      </section>

      <div className="grid min-h-0 grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] gap-3 overflow-hidden">
        <section className="widget-detail-primary traffic-detail-impact grid min-h-0 grid-rows-[2.5rem_minmax(0,1fr)] gap-2.5 overflow-hidden rounded-lg border border-line bg-surface-sunken p-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-extrabold uppercase tracking-[0.18em] text-ink-muted">重要な影響</h2>
            <p className="text-[0.95rem] font-bold text-ink-muted">{severity === "suspended" ? "見合わせを最優先" : severity === "delayed" ? "遅延を優先表示" : severity === "unknown" ? "未確認を通常扱いしない" : "異常なし"}</p>
          </div>
          {affectedLines.length > 0 ? (
            <div className="grid min-h-0 grid-rows-3 gap-2.5">
              {impactLines.map((line) => (
                <TrafficImpactCard key={line.id} line={line} />
              ))}
              {impactLines.length < 3 ? (
                <section className="grid min-h-0 content-start gap-2 overflow-hidden rounded-lg bg-surface-raised px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h3 className="truncate text-2xl font-bold leading-tight text-ink">他の登録路線</h3>
                    <span className="rounded-full bg-ok-soft px-3 py-1 text-sm font-extrabold text-ok">通常</span>
                  </div>
                  <p className="truncate text-base font-semibold text-ink-soft">残り{remainingNormal}路線は通常運行</p>
                </section>
              ) : null}
            </div>
          ) : (
            <div className="grid min-h-0 place-items-center gap-4 rounded-lg bg-surface-raised p-8 text-center">
              <strong className="text-[3.375rem] leading-none text-ok">OK</strong>
              <p className="text-xl font-bold text-ink-soft">通勤・通学に影響する運行情報はありません。</p>
            </div>
          )}
        </section>

        <section className="widget-detail-list traffic-detail-lines grid min-h-0 grid-rows-[2.5rem_minmax(0,1fr)] gap-2.5 overflow-hidden rounded-lg border border-line bg-surface-sunken p-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-extrabold uppercase tracking-[0.18em] text-ink-muted">登録路線</h2>
            <p className="text-[0.95rem] font-bold text-ink-muted">{counts.total}路線</p>
          </div>
          <div className="grid min-h-0 content-start overflow-hidden">
            <div className="grid min-h-[1.875rem] grid-cols-[minmax(0,1fr)_6.25rem_5.5rem_minmax(7.375rem,0.62fr)] items-center gap-2.5 border-b border-line text-[0.6875rem] font-extrabold uppercase tracking-[0.1em] text-ink-muted">
              <span>路線</span>
              <span className="text-center">状態</span>
              <span className="text-center">更新</span>
              <span className="text-right">エリア</span>
            </div>
            {lines.map((line) => (
              <div key={line.id} className="grid min-h-[2.8125rem] grid-cols-[minmax(0,1fr)_6.25rem_5.5rem_minmax(7.375rem,0.62fr)] items-center gap-2.5 border-b border-line text-base">
                <span className="min-w-0">
                  <span className="block truncate font-bold text-ink">{line.name}</span>
                  <span className="block truncate text-[0.8125rem] font-bold text-ink-muted">{line.operator ?? ""}</span>
                </span>
                <span className={`text-center font-extrabold ${getLineTextClass(line)}`}>{getStatusLabel(line)}</span>
                <span className="text-center font-semibold text-ink-muted">{formatTime(line.updatedAt)}</span>
                <span className="truncate text-right font-semibold text-ink-muted">{line.detail ?? "-"}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function TrafficImpactCard({ line }: { line: TrafficLineData }) {
  return (
    <section className="grid min-h-0 content-start gap-2 overflow-hidden rounded-lg bg-surface-raised px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <h3 className="truncate text-2xl font-bold leading-tight text-ink">{line.name}</h3>
        <span className={`rounded-full px-3 py-1 text-sm font-extrabold ${getStatusClass(line)}`}>{getDetailStatusLabel(line)}</span>
      </div>
      <p className="truncate text-base font-semibold text-ink-soft">{line.detail ?? "影響区間は確認中"}</p>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        <TrafficDetailRow label="理由" value={line.reason ?? "-"} />
        <TrafficDetailRow label="復旧見込み" value={line.recoveryEstimate ?? "未定"} />
        <TrafficDetailRow label="振替輸送" value={line.alternateTransport ?? "-"} />
        <TrafficDetailRow label="確認" value={formatTime(line.updatedAt)} />
      </div>
    </section>
  );
}

function TrafficMetric({ label, value, valueClass = "text-ink" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="grid min-h-[4.25rem] min-w-0 content-center rounded-lg bg-control px-3 py-2">
      <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.1em] text-ink-muted">{label}</span>
      <strong className={`mt-1 block truncate text-[1.5625rem] font-extrabold leading-none ${valueClass}`}>{value}</strong>
    </div>
  );
}

function TrafficDetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="text-xs font-extrabold tracking-[0.08em] text-ink-muted">{label}</span>
      <strong className="truncate text-[1.0625rem] font-bold text-ink">{value}</strong>
    </div>
  );
}
