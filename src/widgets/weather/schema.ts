import { z } from "zod";

import { isoDateTimeStringSchema } from "../../utils/schemaPrimitives";

// Single source of the Weather contracts: types in ./types are inferred from these schemas,
// and cache restore validates against them. The Open-Meteo vendor payload is validated separately
// in services/weather/openMeteoAdapter.ts because it is not part of WidgetData.

export const weatherConditionKindSchema = z.enum([
  "clear",
  "mostlyClear",
  "partlyCloudy",
  "overcast",
  "fog",
  "drizzle",
  "rain",
  "heavyRain",
  "snow",
  "heavySnow",
  "sleet",
  "thunderstorm",
  "unknown",
]);

export const weatherTransitionSchema = z.enum(["stable", "then", "occasional", "temporary"]);

export const weatherModifierSchema = z.enum(["rainChance", "thunder", "strongWind"]);

export const weatherSettingsSchema = z.object({
  // Keep providers explicit because APIs that require secrets, such as Google Weather,
  // should be routed through a server boundary instead of being called directly from the browser.
  provider: z.literal("openMeteo"),
  latitude: z.number(),
  longitude: z.number(),
  locationName: z.string(),
  units: z.literal("metric"),
  showTomorrow: z.boolean(),
  showHumidity: z.boolean(),
  showWind: z.boolean(),
});

export const weatherDisplayConditionSchema = z.object({
  kind: weatherConditionKindSchema,
  label: z.string(),
  transition: weatherTransitionSchema,
  secondaryKind: weatherConditionKindSchema.optional(),
  modifiers: z.array(weatherModifierSchema),
  isDaytime: z.boolean(),
});

export const weatherDailySummarySchema = z.object({
  label: z.string(),
  date: z.string().optional(),
  condition: weatherDisplayConditionSchema.optional(),
  highTempC: z.number().optional(),
  lowTempC: z.number().optional(),
  apparentHighTempC: z.number().optional(),
  apparentLowTempC: z.number().optional(),
  precipitationProbabilityPercent: z.number().optional(),
  maxWindSpeedKph: z.number().optional(),
  humidityPercent: z.number().optional(),
  windDirectionDeg: z.number().optional(),
  uvIndexMax: z.number().optional(),
  sunrise: z.string().optional(),
  sunset: z.string().optional(),
});

export const weatherHourlyPointSchema = z.object({
  time: z.string(),
  tempC: z.number(),
  apparentTempC: z.number().optional(),
  condition: weatherDisplayConditionSchema.optional(),
  windSpeedKph: z.number().optional(),
  windDirectionDeg: z.number().optional(),
  humidityPercent: z.number().optional(),
  precipitationProbabilityPercent: z.number().optional(),
  precipitationMm: z.number().optional(),
});

export const weatherDataSchema = z.object({
  locationName: z.string(),
  currentTempC: z.number(),
  apparentTempC: z.number().optional(),
  highTempC: z.number().optional(),
  lowTempC: z.number().optional(),
  conditionLabel: z.string(),
  conditionCode: z.number().optional(),
  displayCondition: weatherDisplayConditionSchema.optional(),
  todayCondition: weatherDisplayConditionSchema.optional(),
  humidityPercent: z.number().optional(),
  windSpeedKph: z.number().optional(),
  windDirectionDeg: z.number().optional(),
  precipitationProbabilityPercent: z.number().optional(),
  todayPrecipitationProbabilityPercent: z.number().optional(),
  todayMaxWindSpeedKph: z.number().optional(),
  dailyForecast: z.array(weatherDailySummarySchema).optional(),
  hourlyForecast: z.array(weatherHourlyPointSchema).optional(),
  updatedAt: isoDateTimeStringSchema,
});
