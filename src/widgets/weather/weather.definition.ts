import { createWeatherService } from "../../services/weather/weatherService";
import { WeatherWidget } from "./WeatherWidget";
import { weatherDataSchema, weatherSettingsSchema } from "./schema";

export const weatherDefinition = {
  type: "weather",
  component: WeatherWidget,
  settingsSchema: weatherSettingsSchema,
  createService: createWeatherService,
  fallbackArea: "main-left",
  defaultRefreshIntervalSec: 1800,
  cacheTtlHours: 3,
  dataSchema: weatherDataSchema,
  isEmpty: () => false,
  detailDisplayMode: "weather",
  refreshAtMidnight: true,
} as const;
