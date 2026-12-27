import { Droplets, Navigation, Umbrella } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { MaterialSymbolIcon } from "../../components/MaterialSymbolIcon";
import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import type { WidgetProps } from "../../types/widget";
import { resolvePublicAssetPath } from "../../utils/publicAssetPath";
import type { WeatherDailySummary, WeatherData, WeatherDisplayCondition, WeatherHourlyPoint, WeatherModifier, WeatherSettings, WeatherSunEventPoint, WeatherTimelinePoint } from "./types";
import { formatConditionLabel, getDisplayCondition, getKindLabel, getMeteoconsIconName, getModifierLabel, unavailableCondition } from "./weatherConditionDisplay";
import { getDailySummaries } from "./weatherDaily";
import { formatHour, formatMeters, formatMetersPerSecond, formatPercent, formatPrecipitation, formatTemp, formatTimelineTime, formatWindDirection, getSunEventLabel } from "./weatherFormatters";
import { getDailyJudgementSummary, getDailyWeatherNote, getHourlyWeatherNote } from "./weatherInsights";
import { buildWeatherTimeline, getCurrentHourlyIndex, getDayMarkerIndexes, getTimelineKey, getUpcomingHours } from "./weatherTimeline";

// Only the single large "now" icon animates. Many animated icons at once (the hourly table) repaint every frame and
// make scrolling janky on the kiosk tablet. Both variants are built by scripts/build-meteocons.mjs.
const animatedMeteoconsBaseUrl = resolvePublicAssetPath("icons/meteocons/animated");
const staticMeteoconsBaseUrl = resolvePublicAssetPath("icons/meteocons/static");

export function WeatherWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<WeatherSettings, WeatherData>) {
  return (
    <WidgetFrame
      cardClassName={`flex flex-col ${isHighlighted ? "ring-2 ring-accent-strong/60" : ""}`}
      error={error}
      hasData={data !== undefined}
      icon={<MaterialSymbolIcon name="partly_cloudy_day" />}
      isEmpty={isEmpty}
      status={status}
      title={config.title}
    >
      {data ? (isHighlighted ? <WeatherDetail data={data} /> : <WeatherQuickLook data={data} />) : null}
    </WidgetFrame>
  );
}

function WeatherQuickLook({ data }: { data: WeatherData }) {
  const now = useNow();

  return (
    <div className="mt-4 grid min-h-0 flex-1 content-between gap-3 overflow-hidden" style={{ gridTemplateRows: "236fr 185fr 189fr" }}>
      <NowWeatherSummary data={data} iconSize={242} tempClassName="text-[3.75rem]" />
      <DailyWeatherSummary judgementHourly={data.hourlyForecast} showSummary summary={getDailySummaries(data)[0]} />
      <NextHoursStrip hourly={getUpcomingHours(data.hourlyForecast ?? [], now)} iconSize={91} />
    </div>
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
            <DailyWeatherSummary detail judgementHourly={hourly} key={summary.label} note={getDailyWeatherNote(summary, index === 0 ? "today" : "tomorrow")} showSummary summary={summary} />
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

function NowWeatherSummary({
  data,
  iconClassName = "",
  iconSize,
  compact = false,
  showApparent = false,
  tempClassName,
}: {
  compact?: boolean;
  data: WeatherData;
  iconClassName?: string;
  iconSize: number;
  showApparent?: boolean;
  tempClassName: string;
}) {
  const condition = getDisplayCondition(data);

  return (
    <div className={`${compact ? "flex justify-between" : "grid"} h-full min-h-0 items-center gap-5 overflow-hidden`} style={compact ? undefined : { gridTemplateColumns: `minmax(0, 1fr) ${iconSize}px` }}>
      <div className="min-w-0">
        <p className={`${compact ? "text-xs" : "text-sm"} uppercase tracking-[0.18em] text-ink-muted`}>現在</p>
        <p className={`${compact ? "mt-0 text-lg" : "mt-1 text-[1.625rem]"} text-ink`}>{data.locationName}</p>
        <div className={`${compact ? "mt-2 flex items-end gap-5" : "mt-1.5"}`}>
          <p className={`font-semibold leading-none text-ink ${tempClassName}`}>{formatTemp(data.currentTempC)}</p>
        </div>
        <p className={`${compact ? "mt-1 text-lg" : "mt-1.5 text-[1.375rem]"} text-ink`}>{formatConditionLabel(condition)}</p>
        <div className={`${compact ? "mt-2 flex flex-wrap gap-x-4 gap-y-1" : "mt-2 grid max-w-[21.25rem] grid-cols-[repeat(2,minmax(132px,1fr))] gap-2"}`}>
          {!compact ? <InlineWeatherStat chip icon={<Droplets size={15} />} label="湿度" value={formatPercent(data.humidityPercent)} /> : null}
          {!compact ? <InlineWeatherStat chip icon={<WindDirectionIcon degrees={data.windDirectionDeg} size={15} />} label="風" value={formatMetersPerSecond(data.windSpeedKph)} /> : null}
          {compact ? <InlineWeatherStat icon={<Droplets size={15} />} label="湿度" value={formatPercent(data.humidityPercent)} /> : null}
          {compact ? <InlineWeatherStat icon={<WindDirectionIcon degrees={data.windDirectionDeg} size={15} />} label="風" value={formatMetersPerSecond(data.windSpeedKph)} /> : null}
          {showApparent ? <InlineWeatherStat icon={<span className="text-sm leading-none">{"\u2197"}</span>} label="体感" value={formatTemp(data.apparentTempC)} /> : null}
        </div>
        <WeatherModifierBadges modifiers={condition.modifiers} />
      </div>
      <div className={`weather-hero-icon grid shrink-0 place-items-center p-1 ${iconClassName}`}>
        <WeatherConditionIcon animated condition={condition} size={iconSize} />
      </div>
    </div>
  );
}

function DailyWeatherSummary({
  compact = false,
  detail = false,
  judgementHourly = [],
  note = "",
  showApparent = false,
  showSummary = false,
  summary,
}: {
  compact?: boolean;
  detail?: boolean;
  judgementHourly?: WeatherHourlyPoint[];
  note?: string;
  showApparent?: boolean;
  showSummary?: boolean;
  summary?: WeatherDailySummary;
}) {
  const condition = summary?.condition ?? unavailableCondition;
  const summaryText = showSummary ? getDailyJudgementSummary(summary, judgementHourly) : "";

  return (
    <div className={`${detail ? "widget-detail-card weather-detail-daily px-3 py-2.5" : compact ? "px-3 py-2" : "px-4 py-2.5"} weather-metric h-full min-h-0 overflow-hidden rounded-lg border border-line bg-surface-sunken`}>
      <div className={`grid h-full min-h-0 items-center ${compact ? "grid-cols-[auto_1fr] gap-2" : detail ? "grid-cols-[96px_minmax(0,1fr)] gap-3" : "grid-cols-[132px_minmax(0,1fr)] gap-3.5"}`}>
        <div className="-ml-2">
          <WeatherConditionIcon condition={condition} size={compact ? 82 : detail ? 96 : 162} />
        </div>
        <div className="min-w-0">
          <div className={`${compact ? "flex min-w-0 items-baseline gap-3" : "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3"}`}>
            <div className="min-w-0">
              <p className={`${compact ? "text-xs" : "text-sm"} shrink-0 uppercase tracking-[0.18em] text-ink-muted`}>{summary?.label ?? "今日"}</p>
              <p className={`${compact ? "text-base" : "text-[1.375rem]"} truncate font-semibold leading-tight text-ink`}>{formatConditionLabel(condition)}</p>
            </div>
            {!compact ? (
              <p className="whitespace-nowrap text-[1.375rem] font-semibold text-ink-muted">
                <span className="text-temp-high">{formatTemp(summary?.highTempC)}</span>
                <span className="mx-1 text-ink-muted">/</span>
                <span className="text-temp-low">{formatTemp(summary?.lowTempC)}</span>
              </p>
            ) : null}
          </div>
          {compact ? <p className="mt-1 text-base font-semibold text-ink-muted">
            <span className="text-temp-high">{formatTemp(summary?.highTempC)}</span>
            <span className="mx-1 text-ink-muted">/</span>
            <span className="text-temp-low">{formatTemp(summary?.lowTempC)}</span>
          </p> : null}
          {summaryText ? <p className={`${compact ? "mt-1 truncate text-sm" : detail ? "mt-1 truncate text-sm" : "mt-1 text-base"} font-semibold leading-tight text-ink-muted`}>{summaryText}</p> : null}
          <div className={`${compact ? "mt-2 flex flex-wrap gap-1.5" : detail ? "mt-2 grid grid-cols-3 gap-2" : "mt-2 grid grid-cols-3 gap-2.5"}`}>
            <QuickStatChip compact={compact} dense={detail} icon={<Umbrella size={15} />} label="降水" value={formatPercent(summary?.precipitationProbabilityPercent)} />
            <QuickStatChip compact={compact} dense={detail} icon={<WindDirectionIcon degrees={summary?.windDirectionDeg} size={15} />} label="風" value={formatMetersPerSecond(summary?.maxWindSpeedKph)} />
            <QuickStatChip compact={compact} dense={detail} icon={<Droplets size={15} />} label="湿度" value={formatPercent(summary?.humidityPercent)} />
            {showApparent ? <QuickStatChip compact={compact} dense={detail} icon={<span className="text-sm leading-none">{"\u2197"}</span>} label="体感" value={`${formatTemp(summary?.apparentHighTempC)} / ${formatTemp(summary?.apparentLowTempC)}`} /> : null}
          </div>
          {detail && note ? <WeatherNote className="mt-2" text={note} /> : null}
        </div>
      </div>
    </div>
  );
}

function InlineWeatherStat({ chip = false, icon, label, value }: { chip?: boolean; icon: ReactNode; label: string; value: string }) {
  return (
    <div className={`${chip ? "min-h-12 min-w-0 rounded-lg bg-control px-3 py-[7px]" : ""} inline-flex items-center gap-1.5 text-base font-semibold text-ink`}>
      <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-control text-accent shadow-sm">{icon}</span>
      <span className="min-w-0">
        <span className="mr-1 text-xs uppercase leading-none tracking-[0.1em] text-ink-muted">{label}</span>
        <span className="whitespace-nowrap text-[17px] leading-none">{value}</span>
      </span>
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

function QuickStatChip({ compact = false, dense = false, icon, label, value }: { compact?: boolean; dense?: boolean; icon: ReactNode; label: string; value: string }) {
  return (
    <div className={`${compact ? "min-w-[6.2rem] rounded-full px-2.5 py-1.5" : dense ? "min-w-0 rounded-lg px-2 py-1" : "min-w-0 rounded-lg px-2.5 py-1.5"} bg-control`}>
      <div className={`${dense ? "gap-1.5" : "gap-2"} flex items-center`}>
        <span className={`${compact || dense ? "h-5 w-5" : "h-6 w-6"} grid place-items-center rounded-full bg-surface-raised text-accent shadow-sm`}>{icon}</span>
        <span className="min-w-0">
          <span className={`${compact || dense ? "text-[0.62rem]" : "text-[13px]"} block uppercase tracking-[0.1em] text-ink-muted`}>{label}</span>
          <span className={`${compact ? "text-sm" : dense ? "text-[0.95rem]" : "text-lg"} block whitespace-nowrap font-semibold leading-tight text-ink`}>{value}</span>
        </span>
      </div>
    </div>
  );
}

function NextHoursStrip({ hourly, iconSize = 34 }: { hourly: WeatherHourlyPoint[]; iconSize?: number }) {
  const points = hourly.slice(0, 6);

  if (points.length === 0) {
    return null;
  }

  return (
    <div className="weather-metric h-full min-h-0 overflow-hidden rounded-lg border border-line bg-surface-sunken px-4 py-2">
      <div className="flex items-center justify-between">
        <p className="text-base uppercase tracking-[0.18em] text-ink-muted">次の時間帯</p>
        <p className="text-base font-medium text-ink-muted">降水・気温</p>
      </div>
      <div className="mt-1.5 grid grid-cols-6 gap-2">
        {points.map((point) => {
          const pointCondition = point.condition ?? unavailableCondition;

          return (
            <div key={point.time} className="grid min-w-0 justify-items-center rounded-md bg-surface-sunken0 px-2 py-1 text-center text-[15px] leading-tight">
              <p className="text-xs font-medium text-ink-muted">{formatHour(point.time)}</p>
              <div className="flex justify-center">
                <WeatherConditionIcon condition={pointCondition} size={iconSize} />
              </div>
              <p className="mt-0.5 text-[15px] font-semibold text-ink">{formatTemp(point.tempC)}</p>
              <p className="text-xs text-rain">{formatPercent(point.precipitationProbabilityPercent)}</p>
            </div>
          );
        })}
      </div>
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

function WeatherConditionIcon({ animated = false, condition, size }: { animated?: boolean; condition: WeatherDisplayCondition; size: number }) {
  const primaryIconName = getMeteoconsIconName(condition.kind, condition.isDaytime);
  const secondaryKind = condition.secondaryKind;
  const secondaryIconName = secondaryKind ? getMeteoconsIconName(secondaryKind, condition.isDaytime) : undefined;

  if (condition.transition === "stable" || secondaryKind === undefined || !secondaryIconName) {
    return <WeatherIconImage animated={animated} iconName={primaryIconName} label={condition.label} size={size} />;
  }

  if (condition.transition === "then") {
    return (
      <div className="flex items-center gap-1" aria-label={formatConditionLabel(condition)}>
        <WeatherIconImage animated={animated} iconName={primaryIconName} label={condition.label} size={Math.round(size * 0.7)} />
        <span className="text-xl font-semibold text-ink-muted">-&gt;</span>
        <WeatherIconImage animated={animated} iconName={secondaryIconName} label={getKindLabel(secondaryKind)} size={Math.round(size * 0.7)} />
      </div>
    );
  }

  return (
    <div className="relative" aria-label={formatConditionLabel(condition)}>
      <WeatherIconImage animated={animated} iconName={primaryIconName} label={condition.label} size={size} />
      <div className="absolute -bottom-1 -right-2 rounded-full bg-surface-raised/90 p-1 shadow-sm">
        <WeatherIconImage animated={animated} iconName={secondaryIconName} label={getKindLabel(secondaryKind)} size={Math.round(size * 0.44)} />
      </div>
    </div>
  );
}

function WeatherIconImage({ animated = false, iconName, label, size }: { animated?: boolean; iconName: string; label: string; size: number }) {
  // The drop shadow is a filter; keep it off the static icons so the many small ones stay cheap to paint.
  return (
    <img
      alt={label}
      className={animated ? "drop-shadow-[0_8px_10px_rgba(15,23,42,0.14)]" : undefined}
      height={size}
      src={`${animated ? animatedMeteoconsBaseUrl : staticMeteoconsBaseUrl}/${iconName}.svg`}
      style={{ height: size, width: size }}
      width={size}
    />
  );
}

function WeatherModifierBadges({ modifiers }: { modifiers: WeatherModifier[] }) {
  if (modifiers.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {modifiers.map((modifier) => (
        <span key={modifier} className="rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent">
          {getModifierLabel(modifier)}
        </span>
      ))}
    </div>
  );
}
