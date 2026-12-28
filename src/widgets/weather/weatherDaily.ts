import { addDays, formatShortWeekdayLabel } from "../../utils/date";
import type { WeatherConditionKind, WeatherDailySummary, WeatherData, WeatherDisplayCondition } from "./types";
import { getDisplayCondition, unavailableCondition } from "./weatherConditionDisplay";

export type WeatherDay = WeatherDailySummary & {
  // Worked out from the current date, not taken from the label: the forecast may have been fetched yesterday.
  date: string;
  isNear: boolean;
  name: string;
  weekday: string;
};

// Today and the days after it.
export function getUpcomingDays(data: WeatherData, now: Date): WeatherDay[] {
  const today = toDateKey(now);
  const tomorrow = toDateKey(addDays(now, 1));

  return getDailySummaries(data, today)
    .filter((day): day is WeatherDailySummary & { date: string } => day.date !== undefined && day.date >= today)
    .map((day) => {
      const date = new Date(`${day.date}T00:00`);
      const isNear = day.date === today || day.date === tomorrow;

      return {
        ...day,
        isNear,
        name: day.date === today ? "今日" : day.date === tomorrow ? "明日" : `${date.getDate()}日`,
        weekday: `(${formatShortWeekdayLabel(date)})`,
      };
    });
}

function getDailySummaries(data: WeatherData, today: string): WeatherDailySummary[] {
  if (data.dailyForecast && data.dailyForecast.length > 0) {
    return data.dailyForecast;
  }

  return [
    {
      label: "今日",
      date: today,
      condition: data.todayCondition ?? getDisplayCondition(data),
      highTempC: data.highTempC,
      lowTempC: data.lowTempC,
      precipitationProbabilityPercent: data.todayPrecipitationProbabilityPercent ?? data.precipitationProbabilityPercent,
    },
  ];
}

function toDateKey(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const wetKinds: WeatherConditionKind[] = ["drizzle", "heavyRain", "heavySnow", "rain", "sleet", "snow", "thunderstorm"];

// The one icon that stands for a day in a list: rain or snow wins over the sky around it.
export function getRepresentativeKind(condition: WeatherDisplayCondition = unavailableCondition): WeatherConditionKind {
  const { kind, secondaryKind } = condition;
  return secondaryKind !== undefined && wetKinds.includes(secondaryKind) ? secondaryKind : kind;
}
