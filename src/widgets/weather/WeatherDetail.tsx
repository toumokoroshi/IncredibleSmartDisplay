import { Droplet, Navigation2, Umbrella, Wind } from "lucide-react";
import { memo, useMemo, useRef, useState, type RefObject } from "react";

import { StaleBadge } from "../../components/StaleBadge";
import { useNow } from "../../hooks/useNow";
import type { WeatherData, WeatherHourlyPoint } from "./types";
import { formatConditionLabel, getDisplayCondition, getMeteoconsIconName, unavailableCondition } from "./weatherConditionDisplay";
import { WeatherConditionIcon, WeatherIconImage } from "./WeatherConditionIcon";
import { getRepresentativeKind, getUpcomingDays, type WeatherDay } from "./weatherDaily";
import { formatHourNumber, formatMeters, formatMinuteTime, formatPercent, formatPrecipitation, formatWindDirection, getSunEventLabel } from "./weatherFormatters";
import { rainBandThresholdPercent } from "./weatherHomeChart";
import { getDailyJudgementSummary } from "./weatherInsights";
import { Temperature } from "./Temperature";
import { buildTimeline, getUpcomingHours, type HourColumn, type RainMark, type SunColumn, type TimelineColumn } from "./weatherTimeline";

const rainNotableThresholdPercent = 20;
// A chosen day opens here: the hours before it are over by the time anyone goes out.
const morningHour = 6;

export function WeatherDetail({ data, isStale }: { data: WeatherData; isStale: boolean }) {
  const now = useNow();
  const hourly = useMemo(() => data.hourlyForecast ?? [], [data.hourlyForecast]);
  const days = getUpcomingDays(data, now);
  const [chosenDate, setChosenDate] = useState<string>();
  const day = days.find(({ date }) => date === chosenDate) ?? days[0];

  const firstTime = getUpcomingHours(hourly, now)[0]?.time;
  const columns = useMemo(
    () => (firstTime === undefined ? [] : buildTimeline(hourly.slice(hourly.findIndex(({ time }) => time === firstTime)), data.dailyForecast ?? [])),
    [data.dailyForecast, firstTime, hourly],
  );
  const { chooseDay, scrollerProps } = useDayScroll(columns, setChosenDate);

  return (
    <div className="widget-detail-root weather-detail-root grid h-full grid-cols-[minmax(0,1fr)_520px] grid-rows-[64px_300px_minmax(0,1fr)] gap-4">
      <CurrentWeather data={data} isStale={isStale} />
      <section className="widget-detail-primary weather-detail-day col-start-1 min-w-0 overflow-hidden rounded-[var(--radius-card)] bg-surface">
        {day ? <DayPanel day={day} hourly={hourly} /> : <p className="grid h-full place-items-center text-xl text-ink-muted">日ごとの予報がありません</p>}
      </section>
      <section className="weather-detail-hours relative col-start-1 min-w-0 overflow-hidden rounded-[var(--radius-card)] bg-surface">
        {columns.length > 0 ? <HourlyTable columns={columns} {...scrollerProps} /> : <p className="grid h-full place-items-center text-xl text-ink-muted">これからの時間別予報がありません</p>}
      </section>
      <DayList days={days} onChoose={chooseDay} selectedDate={day?.date} />
    </div>
  );
}

function CurrentWeather({ data, isStale }: { data: WeatherData; isStale: boolean }) {
  return (
    // Beside the clock and date of HeaderBar, which lies over this row. The animated icon carries a wide empty margin,
    // so it is drawn larger than the row, and the negative margins take the excess back.
    <div className="weather-detail-now -my-3 col-span-2 ml-[468px] flex h-[88px] items-center gap-2.5 justify-self-start">
      <div className="-mx-3">
        <WeatherConditionIcon animated condition={getDisplayCondition(data)} size={88} />
      </div>
      <Temperature className="text-[52px] leading-none tracking-[-0.03em]" value={data.currentTempC} />
      {data.apparentTempC === undefined ? null : <p className="ml-3.5 whitespace-nowrap text-[22px] text-ink-muted">{`体感 ${Math.round(data.apparentTempC)}℃`}</p>}
      {isStale ? <StaleBadge /> : null}
    </div>
  );
}

function DayPanel({ day, hourly }: { day: WeatherDay; hourly: WeatherHourlyPoint[] }) {
  const condition = day.condition ?? unavailableCondition;

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_48px] whitespace-nowrap px-10 pb-[30px] pt-[26px] leading-[1.25]">
      <h2 className="text-[26px] font-normal text-ink-soft">
        <span className="mr-2.5 font-medium text-ink">{day.name}</span>
        {day.isNear ? `${Number(day.date.slice(8))}日` : null}
        {day.weekday}
      </h2>
      <div className="flex items-center gap-10">
        <WeatherConditionIcon condition={condition} size={150} />
        <div className="flex gap-7 text-[104px] leading-none tracking-[-0.03em]">
          <Temperature className="text-temp-high" value={day.highTempC} />
          <Temperature className="text-temp-low" value={day.lowTempC} />
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-6">
        <p className="text-[30px]">{formatConditionLabel(condition)}</p>
        <p className="min-w-0 truncate text-[25px] text-ink-soft">{getDailyJudgementSummary(day, hourly)}</p>
        <p className={`ml-auto flex shrink-0 items-center gap-1.5 text-[34px] tracking-[-0.02em] ${isRainLikely(day.precipitationProbabilityPercent) ? "rounded-full bg-accent py-0.5 pl-2.5 pr-4 text-on-accent" : "text-rain"}`}>
          <Umbrella aria-label="降水確率" size={30} strokeWidth={1.9} />
          {formatPercent(day.precipitationProbabilityPercent)}
        </p>
      </div>
    </div>
  );
}

function DayList({ days, onChoose, selectedDate }: { days: WeatherDay[]; onChoose: (date: string) => void; selectedDate?: string }) {
  return (
    <ul className="widget-detail-list weather-detail-week col-start-2 row-span-2 row-start-2 grid auto-rows-fr overflow-hidden rounded-[var(--radius-card)] bg-surface p-3">
      {days.map((day) => {
        const isSelected = day.date === selectedDate;
        const rain = day.precipitationProbabilityPercent;

        return (
          <li key={day.date} className="min-h-0">
            <button
              type="button"
              aria-pressed={isSelected}
              className={`grid h-full w-full grid-cols-[114px_72px_90px_78px_minmax(0,1fr)] items-center whitespace-nowrap rounded-3xl pl-[22px] pr-[18px] text-left leading-[1.25] ${isSelected ? "bg-accent-soft" : ""}`}
              onClick={() => onChoose(day.date)}
            >
              <span className="text-[25px] text-ink-soft">
                <span className="font-medium text-ink">{day.name}</span>
                {day.isNear ? null : day.weekday}
              </span>
              <WeatherIconImage iconName={getMeteoconsIconName(getRepresentativeKind(day.condition), true)} label={formatConditionLabel(day.condition ?? unavailableCondition)} size={72} />
              <Temperature className="text-right text-[40px] leading-none tracking-[-0.02em] text-temp-high" value={day.highTempC} />
              <Temperature className="text-right text-[40px] leading-none tracking-[-0.02em] text-temp-low" value={day.lowTempC} />
              <span className={`justify-self-end text-[27px] ${isRainLikely(rain) ? "rounded-full bg-accent px-3 py-1 text-on-accent" : getRainTextClass(rain)}`}>{formatPercent(rain)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Keeps the chosen day and the hourly table in step: choosing a day scrolls the table, and scrolling the table by hand
// chooses the day that comes into view.
function useDayScroll(columns: TimelineColumn[], onDayChange: (date: string) => void) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Where our own scrolling is heading. The days it passes on the way are not choices.
  const targetLeftRef = useRef<number>(undefined);

  const chooseDay = (date: string) => {
    onDayChange(date);
    const scroller = scrollerRef.current;
    const dayIndex = columns.findIndex((column) => column.date === date);
    if (!scroller || dayIndex < 0) {
      return;
    }

    const morningIndex = columns.findIndex((column) => column.kind === "hour" && column.date === date && new Date(column.time).getHours() === morningHour);
    const cell = scroller.children[dayIndex === 0 ? 0 : Math.max(dayIndex, morningIndex)] as HTMLElement;
    const left = Math.min(cell.offsetLeft, scroller.scrollWidth - scroller.clientWidth);
    targetLeftRef.current = left;
    scroller.scrollTo({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", left });
  };

  const handleScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }

    if (targetLeftRef.current !== undefined) {
      if (Math.abs(scroller.scrollLeft - targetLeftRef.current) < 2) {
        targetLeftRef.current = undefined;
      }
      return;
    }

    const cells = Array.from(scroller.children) as HTMLElement[];
    const index = cells.findIndex((cell) => cell.offsetLeft + cell.offsetWidth / 2 > scroller.scrollLeft);
    const date = columns[index]?.date;
    if (date !== undefined) {
      onDayChange(date);
    }
  };

  const handleTakeOver = () => {
    targetLeftRef.current = undefined;
  };

  return { chooseDay, scrollerProps: { onScroll: handleScroll, onTakeOver: handleTakeOver, scrollerRef } };
}

function HourlyTable({ columns, onScroll, onTakeOver, scrollerRef }: { columns: TimelineColumn[]; onScroll: () => void; onTakeOver: () => void; scrollerRef: RefObject<HTMLDivElement | null> }) {
  return (
    <>
      <div aria-hidden="true" className="weather-hour-grid absolute inset-y-0 left-0 w-[76px] pl-[26px] text-ink-muted">
        <Umbrella className="row-start-4 text-rain" size={34} strokeWidth={1.9} />
        <Droplet className="row-start-6" size={34} strokeWidth={1.9} />
        <Wind className="row-start-7" size={34} strokeWidth={1.9} />
      </div>
      <div ref={scrollerRef} className="widget-scroll-region weather-detail-hourly absolute inset-y-0 left-[76px] right-0 flex overflow-x-auto overflow-y-hidden" onPointerDown={onTakeOver} onScroll={onScroll} onWheel={onTakeOver}>
        <HourlyColumns columns={columns} />
      </div>
    </>
  );
}

// About two hundred columns, so they are left alone while only the chosen day or the clock changes.
const HourlyColumns = memo(function HourlyColumns({ columns }: { columns: TimelineColumn[] }) {
  return columns.map((column) => (column.kind === "sun" ? <SunEventColumn key={column.time} column={column} /> : <HourlyColumn key={column.time} column={column} />));
});

function getColumnClass({ isNight }: TimelineColumn) {
  return `weather-hour-grid w-[92px] shrink-0 justify-items-center whitespace-nowrap ${isNight ? "bg-surface-night" : ""}`;
}

function SunEventColumn({ column }: { column: SunColumn }) {
  return (
    <div className={getColumnClass(column)}>
      <p className="text-[23px]">{formatMinuteTime(column.time)}</p>
      <WeatherIconImage iconName={column.event} label={getSunEventLabel(column.event)} size={70} />
      {column.rainMark ? <div className={`row-start-4 ${getRainBandClass(column.rainMark)}`} /> : null}
    </div>
  );
}

function HourlyColumn({ column }: { column: HourColumn }) {
  const { extreme, isNewDay, point, rainMark } = column;
  const condition = point.condition ?? unavailableCondition;
  const rain = point.precipitationProbabilityPercent;

  return (
    <div className={`${getColumnClass(column)} ${isNewDay ? "border-l-2 border-line" : ""}`}>
      <p className={isNewDay ? "text-[26px] font-semibold" : "text-[24px] text-ink-soft"}>{isNewDay ? `${new Date(point.time).getDate()}日` : formatHourNumber(point.time)}</p>
      <WeatherIconImage iconName={getMeteoconsIconName(condition.kind, condition.isDaytime)} label={condition.label} size={74} />
      <Temperature className={`text-[36px] tracking-[-0.02em] ${extreme === "high" ? "text-temp-high" : extreme === "low" ? "text-temp-low" : ""}`} value={point.tempC} />
      <p className={`text-[27px] ${rainMark ? `${getRainBandClass(rainMark)} font-medium text-on-accent` : getRainTextClass(rain)}`}>{formatPercent(rain)}</p>
      <p className="text-[22px] text-rain">{formatPrecipitation(point.precipitationMm)}</p>
      <p className="text-[25px] text-ink-soft">{formatPercent(point.humidityPercent)}</p>
      <div className="grid justify-items-center gap-1.5 leading-[1.2]">
        {/* Points where the wind blows to. */}
        <Navigation2 aria-hidden="true" className="text-accent" fill="currentColor" size={22} strokeWidth={0} style={{ transform: `rotate(${(point.windDirectionDeg ?? 0) + 180}deg)` }} />
        <p className="text-[20px] text-ink-muted">{formatWindDirection(point.windDirectionDeg)}</p>
        <p className="text-[24px] text-ink-soft">{formatMeters(point.windSpeedKph)}</p>
      </div>
    </div>
  );
}

function getRainBandClass({ isFirst, isLast }: RainMark) {
  return `grid h-[50px] w-full place-items-center bg-accent ${isFirst ? "rounded-l-full" : ""} ${isLast ? "rounded-r-full" : ""}`;
}

function getRainTextClass(percent = 0) {
  return percent >= rainNotableThresholdPercent ? "text-rain" : "text-ink-muted";
}

function isRainLikely(percent = 0) {
  return percent >= rainBandThresholdPercent;
}
