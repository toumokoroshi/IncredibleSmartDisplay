import { Droplets, Navigation, Umbrella } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { MaterialSymbolIcon } from "../../components/MaterialSymbolIcon";
import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import type { WidgetProps } from "../../types/widget";
import type { WeatherDailySummary, WeatherData, WeatherHourlyPoint, WeatherSettings, WeatherSunEventPoint, WeatherTimelinePoint } from "./types";
import { formatConditionLabel, getDisplayCondition, unavailableCondition } from "./weatherConditionDisplay";
import { WeatherConditionIcon, WeatherIconImage } from "./WeatherConditionIcon";
import { getDailySummaries } from "./weatherDaily";
import { formatMeters, formatMetersPerSecond, formatPercent, formatPrecipitation, formatTemp, formatTimelineTime, formatWindDirection, getSunEventLabel } from "./weatherFormatters";
import { getDailyJudgementSummary, getDailyWeatherNote, getHourlyWeatherNote } from "./weatherInsights";
import { WeatherHome } from "./WeatherHome";
import { buildWeatherTimeline, getCurrentHourlyIndex, getDayMarkerIndexes, getTimelineKey, getUpcomingHours } from "./weatherTimeline";

export function WeatherWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<WeatherSettings, WeatherData>) {
  if (!isHighlighted) {
    return <WeatherHome config={config} data={data} error={error} isEmpty={isEmpty} status={status} />;
  }

  return (
    <WidgetFrame
      cardClassName="flex flex-col"
      error={error}
      hasData={data !== undefined}
      icon={<MaterialSymbolIcon name="partly_cloudy_day" />}
      isEmpty={isEmpty}
      status={status}
      title={config.title}
    >
      {data ? <WeatherDetail data={data} /> : null}
    </WidgetFrame>
  );
}

function WeatherDetail({ data }: { data: WeatherData }) {
  const now = useNow();
  const hourly = data.hourlyForecast ?? [];
  const daily = getDailySummaries(data).slice(0, 2);
  const hourlyNote = getHourlyWeatherNote(getUpcomingHours(hourly, now));

  return (
    <div className="widget-detail-root weather-detail-root mt-3 grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(18rem,0.82fr)] gap-3 overflow-hidden">
      <div className="widget-detail-primary weather-detail-top grid min-h-0 grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-3 overflow-hidden">
        <WeatherDetailNow data={data} />
        <div className="widget-detail-secondary weather-detail-daily-stack grid min-h-0 grid-rows-2 gap-3 overflow-hidden">
          {daily.map((summary, index) => (
            <DailyWeatherSummary hourly={hourly} key={summary.label} note={getDailyWeatherNote(summary, index === 0 ? "today" : "tomorrow")} summary={summary} />
          ))}
        </div>
      </div>

      <div className="widget-scroll-region weather-detail-hourly min-h-0 overflow-hidden">
        <HourlyForecastTable daily={daily} hourly={hourly} large note={hourlyNote} now={now} />
      </div>
    </div>
  );
}

function WeatherDetailNow({ data }: { data: WeatherData }) {
  const condition = getDisplayCondition(data);

  return (
    <div className="weather-detail-now grid h-full min-h-0 grid-cols-[minmax(0,1fr)_16rem] grid-rows-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 overflow-hidden rounded-lg border border-line bg-surface-sunken px-7 py-5">
      <div className="min-w-0">
        <p className="text-[1.0625rem] uppercase tracking-[0.18em] text-ink-muted">現在</p>
        <p className="mt-2 text-[1.75rem] font-semibold text-ink">{data.locationName}</p>
        <p className="mt-3 text-[5.75rem] font-semibold leading-none text-ink">{formatTemp(data.currentTempC)}</p>
        <p className="mt-2.5 text-[2rem] font-semibold leading-tight text-ink">{formatConditionLabel(condition)}</p>
      </div>
      <div className="weather-hero-icon grid shrink-0 place-items-center">
        <WeatherConditionIcon animated condition={condition} size={256} />
      </div>
      <div className="col-span-2 grid min-w-0 grid-cols-4 gap-3">
        <DetailWeatherStat icon={<Droplets size={16} />} label="湿度" value={formatPercent(data.humidityPercent)} />
        <DetailWeatherStat icon={<WindDirectionIcon degrees={data.windDirectionDeg} size={16} />} label="風" value={formatMetersPerSecond(data.windSpeedKph)} />
        <DetailWeatherStat icon={<span className="text-base leading-none">{"\u2197"}</span>} label="体感" value={formatTemp(data.apparentTempC)} />
        <DetailWeatherStat icon={<Umbrella size={16} />} label="降水" value={formatPercent(data.precipitationProbabilityPercent)} />
      </div>
    </div>
  );
}

function DailyWeatherSummary({ hourly, note, summary }: { hourly: WeatherHourlyPoint[]; note: string; summary: WeatherDailySummary }) {
  const condition = summary.condition ?? unavailableCondition;
  const summaryText = getDailyJudgementSummary(summary, hourly);

  return (
    <div className="widget-detail-card weather-detail-daily weather-metric h-full min-h-0 overflow-hidden rounded-lg border border-line bg-surface-sunken px-3 py-2.5">
      <div className="grid h-full min-h-0 grid-cols-[96px_minmax(0,1fr)] items-center gap-3">
        <div className="-ml-2">
          <WeatherConditionIcon condition={condition} size={96} />
        </div>
        <div className="min-w-0">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
            <div className="min-w-0">
              <p className="shrink-0 text-sm uppercase tracking-[0.18em] text-ink-muted">{summary.label}</p>
              <p className="truncate text-[1.375rem] font-semibold leading-tight text-ink">{formatConditionLabel(condition)}</p>
            </div>
            <p className="whitespace-nowrap text-[1.375rem] font-semibold text-ink-muted">
              <span className="text-temp-high">{formatTemp(summary.highTempC)}</span>
              <span className="mx-1 text-ink-muted">/</span>
              <span className="text-temp-low">{formatTemp(summary.lowTempC)}</span>
            </p>
          </div>
          {summaryText ? <p className="mt-1 truncate text-sm font-semibold leading-tight text-ink-muted">{summaryText}</p> : null}
          <div className="mt-2 grid grid-cols-3 gap-2">
            <DailyStat icon={<Umbrella size={15} />} label="降水" value={formatPercent(summary.precipitationProbabilityPercent)} />
            <DailyStat icon={<WindDirectionIcon degrees={summary.windDirectionDeg} size={15} />} label="風" value={formatMetersPerSecond(summary.maxWindSpeedKph)} />
            <DailyStat icon={<Droplets size={15} />} label="湿度" value={formatPercent(summary.humidityPercent)} />
          </div>
          {note ? <WeatherNote className="mt-2" text={note} /> : null}
        </div>
      </div>
    </div>
  );
}

function DailyStat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-control px-2 py-1">
      <div className="flex items-center gap-1.5">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-surface-raised text-accent shadow-sm">{icon}</span>
        <span className="min-w-0">
          <span className="block text-[0.62rem] uppercase tracking-[0.1em] text-ink-muted">{label}</span>
          <span className="block whitespace-nowrap text-[0.95rem] font-semibold leading-tight text-ink">{value}</span>
        </span>
      </div>
    </div>
  );
}

function DetailWeatherStat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="grid min-h-[4.125rem] min-w-0 grid-cols-[34px_minmax(0,1fr)] items-center gap-2.5 rounded-lg bg-control px-3.5 py-2.5">
      <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-surface-raised text-accent shadow-sm">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[11px] uppercase leading-none tracking-[0.1em] text-ink-muted">{label}</span>
        <span className="mt-1 block truncate text-[23px] font-semibold leading-none text-ink">{value}</span>
      </span>
    </div>
  );
}

function WeatherNote({ className = "", text }: { className?: string; text: string }) {
  return (
    <p className={`weather-detail-note grid min-h-9 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 overflow-hidden rounded-lg border border-accent-strong/25 border-l-4 border-l-accent-strong bg-accent-soft px-2.5 py-1.5 text-sm font-semibold leading-tight text-ink ${className}`}>
      <span className="rounded-full bg-surface-raised px-2 py-1 text-xs font-bold text-accent">メモ</span>
      <span className="min-w-0 truncate">{text}</span>
    </p>
  );
}

function HourlyForecastTable({ daily, hourly, large = false, note = "", now }: { daily: WeatherDailySummary[]; hourly: WeatherHourlyPoint[]; large?: boolean; note?: string; now: Date }) {
  const points = buildWeatherTimeline(hourly.slice(0, 48), daily);
  const currentIndex = getCurrentHourlyIndex(points, now);
  const dayMarkers = getDayMarkerIndexes(points);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scrollArea = scrollRef.current;
    const nowCell = scrollArea?.querySelector<HTMLElement>(".weather-hourly-now");
    if (!scrollArea || !nowCell) {
      return;
    }

    const targetLeft = nowCell.offsetLeft - scrollArea.clientWidth * 0.42 + nowCell.clientWidth / 2;
    scrollArea.scrollLeft = Math.max(0, targetLeft);
  }, [currentIndex, points.length]);

  return (
    <div className={`${large && note ? "grid-rows-[3.375rem_minmax(0,1fr)]" : "grid-rows-[minmax(0,1fr)]"} grid h-full min-h-0 overflow-hidden rounded-lg border border-line bg-surface-sunken p-2`}>
      {large && note ? (
        <div className="mb-1.5 flex min-h-0 items-center justify-between gap-4 overflow-hidden">
          <p className="text-base uppercase tracking-[0.18em] text-ink-muted">時間別詳細</p>
          <WeatherNote className="mt-0 min-h-10 max-w-[58%] text-[1.0625rem]" text={note} />
        </div>
      ) : null}
      {points.length > 0 ? (
        <div ref={scrollRef} className={`weather-hourly-scroll min-h-0 overflow-x-auto overflow-y-hidden ${large ? "pb-2" : "pb-8"}`}>
          <div className={`${large ? "auto-cols-[5.8rem]" : "auto-cols-[4.5rem]"} grid min-w-max grid-flow-col items-stretch`}>
            <div className={`${large ? "w-[4.5rem] grid-rows-[2rem_3.55rem_1.9rem_1.9rem_1.9rem_2.45rem] text-[0.95rem]" : "w-[3.5rem] grid-rows-[1.45rem_1.55rem_1.55rem_1.55rem_1.55rem_3.6rem] text-sm"} sticky left-0 z-10 grid bg-surface-sunken font-semibold text-ink-muted`}>
              <HourlyLabel>{"\u6642\u523b"}</HourlyLabel>
              <HourlyLabel>{"\u5929\u6c17"}</HourlyLabel>
              <HourlyLabel>{"\u6c17\u6e29"}</HourlyLabel>
              <HourlyLabel>{"\u964d\u6c34"}</HourlyLabel>
              <HourlyLabel>{"\u96e8\u91cf"}</HourlyLabel>
              <HourlyLabel>{"\u98a8"}</HourlyLabel>
            </div>
            {points.map((timelinePoint, index) => {
              const isPast = index < currentIndex;
              const isNow = index === currentIndex;
              const isDayMarker = dayMarkers.has(index);

              return <HourlyColumn isDayMarker={isDayMarker} isNow={isNow} isPast={isPast} key={getTimelineKey(timelinePoint)} large={large} timelinePoint={timelinePoint} />;
            })}
          </div>
        </div>
      ) : (
        <p className="rounded-lg border border-line px-4 py-6 text-ink-muted">No hourly forecast available.</p>
      )}
    </div>
  );
}

function HourlyLabel({ children }: { children: ReactNode }) {
  return <div className="flex items-center">{children}</div>;
}

function HourlyColumn({ isDayMarker, isNow, isPast, large = false, timelinePoint }: { isDayMarker: boolean; isNow: boolean; isPast: boolean; large?: boolean; timelinePoint: WeatherTimelinePoint }) {
  const isSunEvent = timelinePoint.kind === "sunEvent";
  const point = timelinePoint.kind === "hourly" ? timelinePoint.point : timelinePoint.reference;
  const condition = point?.condition ?? unavailableCondition;

  return (
    <div
      className={[
        large
          ? "grid grid-rows-[2rem_3.55rem_1.9rem_1.9rem_1.9rem_2.45rem] justify-items-center text-center text-[1rem] font-semibold text-ink-soft"
          : "grid grid-rows-[1.45rem_1.55rem_1.55rem_1.55rem_1.55rem_3.6rem] justify-items-center text-center text-[0.82rem] font-normal text-ink-soft",
        isPast ? "opacity-40" : "",
        isDayMarker ? "bg-ink/[0.04]" : "",
      ].join(" ")}
    >
      <div className={`grid w-full place-items-center border-b-2 ${isNow ? "weather-hourly-now border-accent-strong font-semibold text-ink" : "border-line-strong"}`}>{isDayMarker ? "\u660e\u65e5" : formatTimelineTime(timelinePoint)}</div>
      <div className="grid place-items-center">
        {isDayMarker ? <span className={`${large ? "text-[0.95rem]" : "text-xs"} text-ink-muted`}>{"\u660e\u65e5"}</span> : isSunEvent ? <SunEventIcon event={timelinePoint.event.event} size={large ? 46 : 18} /> : <WeatherConditionIcon condition={condition} size={large ? 46 : 18} />}
      </div>
      <div className="grid place-items-center">{isDayMarker ? "--" : isSunEvent ? getSunEventLabel(timelinePoint.event.event) : formatTemp(point?.tempC)}</div>
      <div className="grid place-items-center text-rain">{formatPercent(point?.precipitationProbabilityPercent)}</div>
      <div className={`${large ? "text-[0.95rem]" : "text-[0.72rem]"} grid place-items-center`}>{formatPrecipitation(point?.precipitationMm)}</div>
      <div className={`${large ? "text-[0.82rem] font-semibold" : "text-[0.7rem]"} grid place-items-center leading-none`}>
        <div className="text-accent">
          <WindDirectionIcon degrees={point?.windDirectionDeg} size={large ? 17 : 12} />
        </div>
        <div>{formatWindDirection(point?.windDirectionDeg)}</div>
        <div>{formatMeters(point?.windSpeedKph)}</div>
      </div>
    </div>
  );
}

function SunEventIcon({ event, size }: { event: WeatherSunEventPoint["event"]; size: number }) {
  return <WeatherIconImage iconName={event} label={getSunEventLabel(event)} size={size} />;
}

function WindDirectionIcon({ degrees, size }: { degrees?: number; size: number }) {
  return <Navigation size={size} style={{ transform: `rotate(${degrees ?? 0}deg)` }} />;
}
