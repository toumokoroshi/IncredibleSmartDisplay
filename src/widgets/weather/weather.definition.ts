import { createWeatherService } from "../../services/weather/weatherService";
import { WeatherWidget } from "./WeatherWidget";
import { weatherDataSchema, weatherSettingsSchema } from "./schema";
import type { WeatherData } from "./types";

export const weatherDefinition = {
  type: "weather",
  component: WeatherWidget,
  settingsSchema: weatherSettingsSchema,
  createService: createWeatherService,
  fallbackArea: "main-left",
  defaultRefreshIntervalSec: 1800,
  cacheTtlHours: 3,
  validateData: (data: unknown): data is WeatherData => weatherDataSchema.safeParse(data).success,
  isEmpty: () => false,
  detailDisplayMode: "weather",
  refreshAtMidnight: true,
} as const;
