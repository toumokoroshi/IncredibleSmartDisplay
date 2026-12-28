import type { WeatherConditionKind, WeatherDisplayCondition, WeatherHourlyPoint } from "../../widgets/weather";
import { getKindLabel } from "../../widgets/weather/weatherConditionDisplay";

// Open-Meteo sums a day up as its single worst weather code, so one wet hour makes the whole day "rain". This reads
// the hours people are up instead and says how the day goes: "clear, then rain" or "cloudy with occasional rain".
const firstHour = 6;
const afternoonHour = 15;
const minHours = 12;

type Group = "clear" | "cloudy" | "snow" | "wet";

const groupOfKind: Partial<Record<WeatherConditionKind, Group>> = {
  clear: "clear",
  mostlyClear: "clear",
  partlyCloudy: "clear",
  overcast: "cloudy",
  fog: "cloudy",
  drizzle: "wet",
  rain: "wet",
  heavyRain: "wet",
  thunderstorm: "wet",
  sleet: "snow",
  snow: "snow",
  heavySnow: "snow",
};

// Ties go to the weather that matters more.
const groupsByWeight: Group[] = ["snow", "wet", "cloudy", "clear"];
const kindsBySeverity: WeatherConditionKind[] = ["thunderstorm", "heavySnow", "heavyRain", "snow", "rain", "sleet", "drizzle"];

type HourKind = { group: Group; hour: number; kind: WeatherConditionKind };

export function summarizeDayCondition(date: string, hourly: WeatherHourlyPoint[], fallback: WeatherDisplayCondition): WeatherDisplayCondition {
  const hours = hourly.flatMap(({ condition, time }): HourKind[] => {
    const group = condition && groupOfKind[condition.kind];
    const hour = Number(time.slice(11, 13));
    return group && time.startsWith(date) && hour >= firstHour ? [{ group, hour, kind: condition.kind }] : [];
  });

  if (hours.length < minHours) {
    return fallback;
  }

  const early = getDominantGroup(hours.filter(({ hour }) => hour < afternoonHour));
  const late = getDominantGroup(hours.filter(({ hour }) => hour >= afternoonHour));
  const main = findLargestGroup(hours, groupsByWeight) as Group;
  const others = groupsByWeight.filter((group) => group !== main);
  // A couple of wet hours are worth a mention; a couple of cloudy ones are not.
  const wet = findLargestGroup(hours, others.filter(isWet), 2);

  // There is room for two kinds of weather, so rain that "clear, then cloudy" would leave out comes first.
  if (early && late && early !== late && (wet === undefined || isWet(early) || isWet(late))) {
    return describe(fallback, hours, early, "then", late);
  }

  if (wet) {
    return describe(fallback, hours, main, countHours(hours, wet) < hours.length / 4 ? "temporary" : "occasional", wet);
  }

  const dry = findLargestGroup(hours, others.filter((group) => !isWet(group)), Math.ceil(hours.length / 4));
  return dry ? describe(fallback, hours, main, "occasional", dry) : describe(fallback, hours, main);
}

function describe(fallback: WeatherDisplayCondition, hours: HourKind[], main: Group, transition: WeatherDisplayCondition["transition"] = "stable", other?: Group): WeatherDisplayCondition {
  const kind = getGroupKind(hours, main, other !== undefined);

  return {
    isDaytime: true,
    kind,
    label: getKindLabel(kind),
    modifiers: fallback.modifiers,
    transition,
    ...(other === undefined ? {} : { secondaryKind: getGroupKind(hours, other, true) }),
  };
}

function getGroupKind(hours: HourKind[], group: Group, isCombined: boolean): WeatherConditionKind {
  const counts = new Map<WeatherConditionKind, number>();
  for (const { kind } of hours.filter((hour) => hour.group === group)) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const kinds = [...counts.keys()];

  if (isWet(group)) {
    const bySeverity = kindsBySeverity.filter((kind) => counts.has(kind));
    return bySeverity.find((kind) => (counts.get(kind) ?? 0) >= 2) ?? (bySeverity[0] as WeatherConditionKind);
  }

  const mostCommon = kinds.reduce((best, kind) => ((counts.get(kind) ?? 0) > (counts.get(best) ?? 0) ? kind : best));
  // Its own label is already a combination ("clear with occasional clouds").
  return isCombined && mostCommon === "partlyCloudy" ? "mostlyClear" : mostCommon;
}

function isWet(group: Group) {
  return group === "wet" || group === "snow";
}

function getDominantGroup(hours: HourKind[]) {
  return groupsByWeight.find((group) => countHours(hours, group) > hours.length / 2);
}

function findLargestGroup(hours: HourKind[], groups: Group[], minCount = 1) {
  return groups
    .filter((group) => countHours(hours, group) >= minCount)
    .reduce<Group | undefined>((best, group) => (best === undefined || countHours(hours, group) > countHours(hours, best) ? group : best), undefined);
}

function countHours(hours: HourKind[], group: Group) {
  return hours.filter((hour) => hour.group === group).length;
}
