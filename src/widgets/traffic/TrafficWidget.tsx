import { CircleCheck, CircleQuestionMark, CircleX, Clock } from "lucide-react";

import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import type { WidgetProps } from "../../types/widget";
import { formatDistanceToNowLabel, formatHourMinuteLabel } from "../../utils/date";
import { getDisplayLines, getLineMark, type TrafficDisplayLine } from "./trafficStatusDisplay";
import type { TrafficData, TrafficSettings } from "./types";

export function TrafficWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<TrafficSettings, TrafficData>) {
  useNow();
  const lines = getDisplayLines(config.settings, data);

  if (status === "loading" || lines.length === 0) {
    const frame = <WidgetFrame error={error} hasData={false} isEmpty={isEmpty} showHeading={false} status={status} title={config.title} />;
    return isHighlighted ? <div className="h-full pt-20">{frame}</div> : frame;
  }

  // Old data must not pass for the current state, so its age takes the place of the status.
  const age = status === "stale" && data ? formatDistanceToNowLabel(data.generatedAt ?? data.updatedAt) : undefined;

  return isHighlighted ? <TrafficDetail age={age} lines={lines} /> : <TrafficHome age={age} lines={lines} />;
}

const toneDisplay = {
  normal: { Icon: CircleCheck, iconClass: "text-ok", tileClass: "bg-surface text-ink" },
  delayed: { Icon: Clock, iconClass: "", tileClass: "bg-warn-fill text-on-warn-fill" },
  suspended: { Icon: CircleX, iconClass: "", tileClass: "bg-alert-fill text-on-alert-fill" },
  unknown: { Icon: CircleQuestionMark, iconClass: "", tileClass: "bg-neutral-fill text-on-neutral-fill" },
};

function LineMark({ className, line }: { className: string; line: TrafficDisplayLine }) {
  const mark = getLineMark(line);

  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-white font-semibold leading-none text-[#1f1f1f] ${className}`} style={{ borderColor: mark.color }}>
      {mark.letters}
    </span>
  );
}

function TrafficHome({ age, lines }: { age?: string; lines: TrafficDisplayLine[] }) {
  return (
    <ul className="traffic-home grid h-full auto-cols-fr grid-flow-col gap-4">
      {lines.map((line) => {
        const tone = age === undefined ? line.tone : "unknown";
        const { Icon, iconClass, tileClass } = toneDisplay[tone];

        return (
          <li key={line.id} data-tone={tone} className={`traffic-home-tile flex min-w-0 flex-col justify-between overflow-hidden rounded-[var(--radius-card)] px-[26px] pb-[22px] pt-6 ${tileClass}`}>
            <div className="flex items-center justify-between">
              <LineMark className="h-16 w-16 border-[6px] text-[23px]" line={line} />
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

function TrafficDetail({ age, lines }: { age?: string; lines: TrafficDisplayLine[] }) {
  return (
    <ul className="widget-detail-root widget-detail-list traffic-detail-root grid h-full auto-rows-fr gap-4 pt-20">
      {lines.map((line) => {
        const tone = age === undefined ? line.tone : "unknown";
        const { Icon, iconClass, tileClass } = toneDisplay[tone];
        const isNormal = tone === "normal";

        return (
          <li key={line.id} data-tone={tone} className={`traffic-detail-line grid min-h-0 grid-cols-[112px_372px_minmax(0,1fr)] items-center gap-x-8 overflow-hidden rounded-[var(--radius-card)] px-11 ${tileClass}`}>
            <LineMark className="h-28 w-28 border-[10px] text-[40px]" line={line} />
            <div className="min-w-0 whitespace-nowrap leading-[1.25]">
              <p className={`truncate text-[30px] ${isNormal ? "text-ink-soft" : ""}`}>{line.name}</p>
              <div className="flex items-center gap-3.5">
                <Icon aria-hidden="true" className={`shrink-0 ${iconClass}`} size={54} strokeWidth={1.7} />
                <p className={`truncate text-[58px] ${isNormal ? "" : "font-medium"}`}>{age ?? line.status}</p>
              </div>
            </div>
            <div className="min-w-0">
              <p className={`line-clamp-4 [overflow-wrap:anywhere] text-[30px] leading-[1.55] ${isNormal ? "text-ink-soft" : ""}`}>{age === undefined ? line.text : `前回は「${line.status}」。${line.text}`}</p>
              {line.updatedAt ? <p className={`mt-2 text-[22px] ${isNormal ? "text-ink-muted" : ""}`}>{`${formatHourMinuteLabel(line.updatedAt)} 時点`}</p> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
