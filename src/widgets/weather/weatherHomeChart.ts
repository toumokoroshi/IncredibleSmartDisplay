import type { WeatherDisplayCondition, WeatherHourlyPoint } from "./types";
import { getUpcomingHours } from "./weatherTimeline";

// Geometry of the home weather card: eight columns three hours apart, a temperature curve through them, and the
// chance of rain below. All lengths are in the units of the card's own viewBox.
export const chartWidth = 1024;
export const chartHeight = 356;

export const rainBandThresholdPercent = 50;

const hourMs = 60 * 60 * 1000;
const columnIntervalHours = 3;
const columnCount = 8;
const leftEdge = 52;
const rightEdge = 980;
// The first column can be up to two hours after the first upcoming hour, and the eighth is 21 hours later.
const hourWidth = (rightEdge - leftEdge) / (columnIntervalHours * columnCount - 1);
const curveTop = 182;
const curveBottom = 246;
// Keeps an almost flat day from being drawn as a steep one.
const minTempRangeC = 6;
const bandMinWidth = 140;
const bandMargin = 16;
const rainTextHalfWidth = 28;

type ChartPoint = { x: number; y: number };

export type ChartColumn = {
  condition?: WeatherDisplayCondition;
  hourLabel: string;
  isNewDay: boolean;
  key: string;
  // Highest chance of rain around this column. Undefined where a band already shows it.
  rain?: { isPeak: boolean; percent: number };
  spot: ChartPoint & { extreme?: "high" | "low"; tempC: number };
  x: number;
};

export type RainBand = { center: number; endTime: string; percent: number; startTime: string; width: number };

export type HomeChart = {
  bands: RainBand[];
  columns: ChartColumn[];
  curve: string;
  curveRange: { bottom: number; top: number };
  highTempC: number;
  lowTempC: number;
  // Undefined when the forecast has no rain probability at all.
  maxRainPercent?: number;
};

type HourOnChart = { point: WeatherHourlyPoint; x: number };

export function buildHomeChart(hourly: WeatherHourlyPoint[], now: Date): HomeChart | null {
  const upcoming = getUpcomingHours(hourly, now);
  const firstHour = upcoming[0];
  if (!firstHour) {
    return null;
  }

  const origin = new Date(firstHour.time).getTime();
  const place = (point: WeatherHourlyPoint): HourOnChart => ({ point, x: leftEdge + ((new Date(point.time).getTime() - origin) / hourMs) * hourWidth });
  const hours = upcoming.map(place);
  const columnHours = hours.filter(({ point }) => new Date(point.time).getHours() % columnIntervalHours === 0).slice(0, columnCount);
  const lastColumn = columnHours.at(-1);
  if (!lastColumn) {
    return null;
  }

  const shownHours = hours.filter(({ x }) => x <= lastColumn.x + 1);
  const high = shownHours.reduce((best, hour) => (hour.point.tempC > best.point.tempC ? hour : best));
  const low = shownHours.reduce((best, hour) => (hour.point.tempC < best.point.tempC ? hour : best));
  const range = Math.max(high.point.tempC - low.point.tempC, minTempRangeC);
  const toY = (tempC: number) => curveBottom - ((tempC - low.point.tempC) / range) * (curveBottom - curveTop);

  // One hour past each side, so that the line runs off the card instead of stopping inside it.
  const curvePoints = hourly
    .map(place)
    .filter(({ x }) => x > leftEdge - hourWidth * 2.5 && x < chartWidth + hourWidth)
    .map(({ point, x }) => ({ x, y: toY(point.tempC) }));

  const spots = columnHours.map((column): ChartColumn["spot"] => ({ tempC: column.point.tempC, x: column.x, y: toY(column.point.tempC) }));
  // On a flat day there is nothing to single out.
  if (Math.round(high.point.tempC) !== Math.round(low.point.tempC)) {
    markExtreme(spots, high, "high", toY);
    markExtreme(spots, low, "low", toY);
  }

  const bands = buildRainBands(shownHours, columnHours);
  const columnRain = getColumnRain(shownHours, columnHours, bands);
  const rainValues = shownHours.flatMap(({ point }) => point.precipitationProbabilityPercent ?? []);
  const peakPercent = Math.max(...columnRain.map((percent) => percent ?? -1));
  const peakIndex = bands.length > 0 ? -1 : columnRain.indexOf(peakPercent);

  return {
    bands,
    columns: columnHours.map(({ point, x }, index) => {
      const time = new Date(point.time);
      const isNewDay = time.getHours() === 0;
      const percent = columnRain[index];

      return {
        condition: point.condition,
        hourLabel: isNewDay ? `${time.getDate()}日` : `${time.getHours()}時`,
        isNewDay,
        key: point.time,
        rain: percent === undefined ? undefined : { isPeak: index === peakIndex, percent },
        spot: spots[index] as ChartColumn["spot"],
        x,
      };
    }),
    curve: toSmoothPath(curvePoints),
    curveRange: { bottom: toY(low.point.tempC), top: toY(high.point.tempC) },
    highTempC: high.point.tempC,
    lowTempC: low.point.tempC,
    maxRainPercent: rainValues.length > 0 ? Math.max(...rainValues) : undefined,
  };
}

// The real high or low often falls between two columns. The nearest column then shows that hour instead of its own,
// so the large number is never lower than the high or higher than the low.
function markExtreme(spots: ChartColumn["spot"][], extremeHour: HourOnChart, extreme: "high" | "low", toY: (tempC: number) => number) {
  const tempC = extremeHour.point.tempC;
  const sameTempIndex = spots.findIndex((spot) => Math.round(spot.tempC) === Math.round(tempC) && spot.extreme === undefined);
  const index = sameTempIndex >= 0 ? sameTempIndex : findNearestIndex(spots.map((spot) => spot.x), extremeHour.x);
  const spot = spots[index] as ChartColumn["spot"];

  spots[index] = sameTempIndex >= 0 ? { ...spot, extreme } : { extreme, tempC, x: extremeHour.x, y: toY(tempC) };
}

function buildRainBands(hours: HourOnChart[], columns: HourOnChart[]): RainBand[] {
  const spans: { hours: HourOnChart[]; percent: number }[] = [];

  hours.forEach((hour, index) => {
    const percent = hour.point.precipitationProbabilityPercent ?? 0;
    if (percent < rainBandThresholdPercent) {
      return;
    }
    const span = spans.at(-1);
    if (span && index > 0 && span.hours.at(-1) === hours[index - 1]) {
      span.hours.push(hour);
      span.percent = Math.max(span.percent, percent);
    } else {
      spans.push({ hours: [hour], percent });
    }
  });

  const bands: RainBand[] = [];
  for (const span of spans) {
    const first = span.hours[0] as HourOnChart;
    const last = span.hours.at(-1) as HourOnChart;
    const band = placeBand(first, last, span.percent, columns);
    const previous = bands.at(-1);

    // Two showers too close to be drawn apart become one band.
    if (previous && previous.center + previous.width / 2 > band.center - band.width / 2) {
      const left = previous.center - previous.width / 2;
      const right = band.center + band.width / 2;
      bands[bands.length - 1] = { center: (left + right) / 2, endTime: band.endTime, percent: Math.max(previous.percent, band.percent), startTime: previous.startTime, width: right - left };
    } else {
      bands.push(band);
    }
  }
  return bands;
}

function placeBand(first: HourOnChart, last: HourOnChart, percent: number, columns: HourOnChart[]): RainBand {
  const clearance = rainTextHalfWidth + 8;
  let left = first.x - hourWidth / 2;
  let right = last.x + hourWidth / 2;

  // Give way to the number of a dry column right beside the band.
  for (const { x } of columns) {
    if (x < first.x) {
      left = Math.max(left, x + clearance);
    } else if (x > last.x) {
      right = Math.min(right, x - clearance);
    }
  }

  let width = right - left;
  let center = (left + right) / 2;
  if (width < bandMinWidth) {
    // Too short for its own text: widen it, and within the hours it must still cover, line it up with a column.
    width = bandMinWidth;
    const columnX = columns[findNearestIndex(columns.map(({ x }) => x), center)]?.x ?? center;
    center = clamp(columnX, right - width / 2, left + width / 2);
  }

  return {
    center: clamp(center, bandMargin + width / 2, chartWidth - bandMargin - width / 2),
    endTime: last.point.time,
    percent,
    startTime: first.point.time,
    width,
  };
}

function getColumnRain(hours: HourOnChart[], columns: HourOnChart[], bands: RainBand[]) {
  const columnXs = columns.map(({ x }) => x);
  const percents: (number | undefined)[] = columns.map(() => undefined);

  for (const { point, x } of hours) {
    const percent = point.precipitationProbabilityPercent;
    if (percent === undefined || percent >= rainBandThresholdPercent) {
      continue;
    }
    const index = findNearestIndex(columnXs, x);
    percents[index] = Math.max(percents[index] ?? 0, percent);
  }

  return percents.map((percent, index) => {
    const x = columnXs[index] as number;
    return bands.some((band) => Math.abs(band.center - x) < band.width / 2 + rainTextHalfWidth) ? undefined : percent;
  });
}

function findNearestIndex(xs: number[], target: number) {
  return xs.reduce((best, x, index) => (Math.abs(x - target) < Math.abs((xs[best] as number) - target) ? index : best), 0);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

// Catmull-Rom spline as cubic Beziers: passes through every hour.
function toSmoothPath(points: ChartPoint[]) {
  const format = (value: number) => value.toFixed(1);

  return points
    .map((point, index) => {
      const start = points[index - 1];
      if (!start) {
        return `M${format(point.x)} ${format(point.y)}`;
      }
      const before = points[index - 2] ?? start;
      const after = points[index + 1] ?? point;
      return `C${format(start.x + (point.x - before.x) / 6)} ${format(start.y + (point.y - before.y) / 6)} ${format(point.x - (after.x - start.x) / 6)} ${format(point.y - (after.y - start.y) / 6)} ${format(point.x)} ${format(point.y)}`;
    })
    .join("");
}
