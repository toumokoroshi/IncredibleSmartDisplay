import type { WeatherDailySummary, WeatherHourlyPoint, WeatherSunEventPoint } from "./types";
import { rainBandThresholdPercent } from "./weatherHomeChart";

// The forecast starts at midnight, so anything about "from now on" has to drop the hours already gone.
export function getUpcomingHours(hourly: WeatherHourlyPoint[], now: Date) {
  return hourly.filter((point) => new Date(point.time).getTime() >= now.getTime());
}

export type RainMark = { isFirst: boolean; isLast: boolean };

type ColumnBase = {
  date: string;
  isNight: boolean;
  // Set while rain is likely. Neighbouring marked columns join into one band.
  rainMark?: RainMark;
  time: string;
};

export type HourColumn = ColumnBase & { extreme?: "high" | "low"; isNewDay: boolean; kind: "hour"; point: WeatherHourlyPoint };
export type SunColumn = ColumnBase & { event: WeatherSunEventPoint["event"]; kind: "sun" };
export type TimelineColumn = HourColumn | SunColumn;

// Columns of the hourly table on the detail screen: every hour, with sunrise and sunset between them.
export function buildTimeline(hourly: WeatherHourlyPoint[], daily: WeatherDailySummary[]): TimelineColumn[] {
  const hours = hourly.map(
    (point): HourColumn => ({
      date: point.time.slice(0, 10),
      isNewDay: new Date(point.time).getHours() === 0,
      isNight: point.condition?.isDaytime === false,
      kind: "hour",
      point,
      time: point.time,
    }),
  );
  markDailyExtremes(hours);

  const first = hours[0];
  const last = hours.at(-1);
  if (!first || !last) {
    return [];
  }

  const suns = daily
    .flatMap((day): SunColumn[] => [
      ...(day.sunrise ? [toSunColumn("sunrise", day.sunrise)] : []),
      ...(day.sunset ? [toSunColumn("sunset", day.sunset)] : []),
    ])
    .filter(({ time }) => toMs(time) > toMs(first.time) && toMs(time) < toMs(last.time));

  const columns = [...hours, ...suns].sort((left, right) => toMs(left.time) - toMs(right.time));
  markRain(columns);
  return columns;
}

function toSunColumn(event: SunColumn["event"], time: string): SunColumn {
  return { date: time.slice(0, 10), event, isNight: event === "sunset", kind: "sun", time };
}

function toMs(time: string) {
  return new Date(time).getTime();
}

function markDailyExtremes(hours: HourColumn[]) {
  for (const date of new Set(hours.map((hour) => hour.date))) {
    const day = hours.filter((hour) => hour.date === date);
    const high = day.reduce((best, hour) => (hour.point.tempC > best.point.tempC ? hour : best));
    const low = day.reduce((best, hour) => (hour.point.tempC < best.point.tempC ? hour : best));

    // On a flat day there is nothing to single out.
    if (Math.round(high.point.tempC) !== Math.round(low.point.tempC)) {
      high.extreme = "high";
      low.extreme = "low";
    }
  }
}

function markRain(columns: TimelineColumn[]) {
  const isLikely = (column?: TimelineColumn) => column?.kind === "hour" && (column.point.precipitationProbabilityPercent ?? 0) >= rainBandThresholdPercent;
  // Sunset in the middle of a rainy evening must not cut the band in two.
  const isMarked = columns.map((column, index) => (column.kind === "hour" ? isLikely(column) : isLikely(columns[index - 1]) && isLikely(columns[index + 1])));

  columns.forEach((column, index) => {
    if (isMarked[index]) {
      column.rainMark = { isFirst: !isMarked[index - 1], isLast: !isMarked[index + 1] };
    }
  });
}
