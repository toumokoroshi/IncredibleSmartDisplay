import { Umbrella } from "lucide-react";
import { useId } from "react";

import { StaleBadge } from "../../components/StaleBadge";
import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import type { WidgetProps } from "../../types/widget";
import type { WeatherData, WeatherHourlyPoint, WeatherSettings } from "./types";
import { formatConditionLabel, getDisplayCondition, getMeteoconsIconName, unavailableCondition } from "./weatherConditionDisplay";
import { WeatherConditionIcon } from "./WeatherConditionIcon";
import { celsius, formatTemp } from "./weatherFormatters";
import { Temperature } from "./Temperature";
import { buildHomeChart, chartHeight, chartWidth, type ChartColumn, type HomeChart, type RainBand } from "./weatherHomeChart";
import { staticMeteoconsBaseUrl } from "./weatherIcons";

export function WeatherHome({ config, data, error, isEmpty, status }: WidgetProps<WeatherSettings, WeatherData>) {
  return (
    <div className="weather-home grid h-full grid-rows-[232px_minmax(0,1fr)] gap-4">
      {data ? <CurrentWeather data={data} isStale={status === "stale"} /> : <div />}
      <WidgetFrame cardPaddingClassName="p-0" error={error} hasData={data !== undefined} isEmpty={isEmpty} showHeading={false} showStaleBadge={false} status={status} title={config.title}>
        {data ? <WeatherChart hourly={data.hourlyForecast ?? []} /> : null}
      </WidgetFrame>
    </div>
  );
}

function CurrentWeather({ data, isStale }: { data: WeatherData; isStale: boolean }) {
  const condition = getDisplayCondition(data);

  return (
    // Clearly smaller than the clock beside it. The right margin leaves room for the refresh button of HomeHeader.
    <div className="weather-home-now mr-[72px] grid grid-cols-[132px_auto] content-end items-center gap-x-3.5 justify-self-end pb-2.5">
      {/* The animated icons carry a wide empty margin, so they are drawn past the box that their visible part fills. */}
      <div className="relative h-28">
        <div className="absolute -inset-x-8 -inset-y-[42px]">
          <WeatherConditionIcon animated condition={condition} size={196} />
        </div>
      </div>
      <Temperature className="text-[104px] leading-none tracking-[-0.04em]" value={data.currentTempC} />
      <div className="col-span-2 mt-4 flex items-center gap-[18px] whitespace-nowrap leading-[1.25]">
        <p className="text-[32px] text-ink-soft">{formatConditionLabel(condition)}</p>
        {isStale ? <StaleBadge /> : data.apparentTempC === undefined ? null : <p className="text-[26px] text-ink-muted">{`体感 ${Math.round(data.apparentTempC)}℃`}</p>}
      </div>
    </div>
  );
}

function WeatherChart({ hourly }: { hourly: WeatherHourlyPoint[] }) {
  const now = useNow();
  const gradientId = useId();
  const chart = buildHomeChart(hourly, now);

  if (chart === null) {
    return <p className="grid h-full place-items-center text-xl text-ink-muted">これからの時間別予報がありません</p>;
  }

  return (
    <svg className="weather-home-chart block h-full w-full" viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={describeChart(chart)}>
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={chart.curveRange.top} y2={chart.curveRange.bottom + 0.1}>
          <stop stopColor="var(--temp-high)" />
          <stop offset="1" stopColor="var(--temp-low)" />
        </linearGradient>
      </defs>
      {chart.columns.map((column) => (
        <ColumnHead key={column.key} column={column} />
      ))}
      <path d={chart.curve} fill="none" stroke={`url(#${gradientId})`} strokeLinecap="round" strokeWidth="5" />
      {chart.columns.map((column) => (
        <TemperatureSpot key={column.key} spot={column.spot} />
      ))}
      <RainRow chart={chart} />
    </svg>
  );
}

function ColumnHead({ column }: { column: ChartColumn }) {
  const condition = column.condition ?? unavailableCondition;

  return (
    <>
      <image href={`${staticMeteoconsBaseUrl}/${getMeteoconsIconName(condition.kind, condition.isDaytime)}.svg`} x={column.x - 37} y="10" width="74" height="74" />
      <text x={column.x} y="104" textAnchor="middle" fontSize="22" fontWeight={column.isNewDay ? 500 : 400} fill={column.isNewDay ? "var(--ink)" : "var(--ink-soft)"}>
        {column.hourLabel}
      </text>
    </>
  );
}

function TemperatureSpot({ spot }: { spot: ChartColumn["spot"] }) {
  const isExtreme = spot.extreme !== undefined;
  const color = spot.extreme === "high" ? "var(--temp-high)" : spot.extreme === "low" ? "var(--temp-low)" : undefined;
  const label = String(Math.round(spot.tempC));
  // Digits and the small unit take a little over half their size. Keeps wide values such as -10℃ inside the card.
  const halfWidth = ((label.length + 1) * (isExtreme ? 68 : 42) * 0.58) / 2;

  return (
    <>
      <circle cx={spot.x} cy={spot.y} r={isExtreme ? 9 : 6} fill={color ?? "var(--ink)"} stroke="var(--surface)" strokeWidth="4" />
      <text x={Math.min(Math.max(spot.x + 6, halfWidth + 4), chartWidth - halfWidth - 4)} y={spot.y - 17} textAnchor="middle" fontSize={isExtreme ? 68 : 42} letterSpacing="-1.5" fill={color ?? "var(--ink-soft)"}>
        {label}
        <tspan fontSize="60%" letterSpacing="0">
          {celsius}
        </tspan>
      </text>
    </>
  );
}

function RainRow({ chart }: { chart: HomeChart }) {
  // Nothing to compare between the columns, so one mark says it all.
  if (!chart.maxRainPercent) {
    return (
      <g color="var(--ink-muted)">
        <Umbrella x={30} y={284} size={34} />
        <text x="74" y="314" fontSize="34" fill="currentColor">
          {chart.maxRainPercent === undefined ? "--%" : "0%"}
        </text>
      </g>
    );
  }

  return (
    <>
      {chart.columns.map(({ key, rain, x }) =>
        rain === undefined ? null : rain.isPeak ? (
          <g key={key} color="var(--rain)">
            <Umbrella x={x - 58} y={288} size={31} />
            <text x={x + 16} y="315" textAnchor="middle" fontSize="36" fill="currentColor">
              {rain.percent}%
            </text>
          </g>
        ) : (
          <text key={key} x={x} y="314" textAnchor="middle" fontSize="30" fill={rain.percent >= 20 ? "var(--rain)" : "var(--ink-muted)"}>
            {rain.percent}%
          </text>
        ),
      )}
      {chart.bands.map((band) => (
        <RainBandMark key={band.startTime} band={band} />
      ))}
    </>
  );
}

function RainBandMark({ band }: { band: RainBand }) {
  return (
    <g className="weather-home-rain-band" color="var(--on-accent)">
      <rect x={band.center - band.width / 2} y="272" width={band.width} height="62" rx="31" fill="var(--accent)" />
      <Umbrella x={band.center - 60} y={286} size={34} />
      <text x={band.center + 20} y="317" textAnchor="middle" fontSize="39" letterSpacing="-1" fill="currentColor">
        {band.percent}%
      </text>
    </g>
  );
}

function describeChart(chart: HomeChart) {
  const rain = chart.maxRainPercent === undefined ? "降水確率は不明" : `降水確率は最大${chart.maxRainPercent}%`;
  return `これから24時間の予報。最高${formatTemp(chart.highTempC)}、最低${formatTemp(chart.lowTempC)}、${rain}`;
}
