import type { z } from "zod";

import type {
  weatherConditionKindSchema,
  weatherDailySummarySchema,
  weatherDataSchema,
  weatherDisplayConditionSchema,
  weatherHourlyPointSchema,
  weatherModifierSchema,
  weatherSettingsSchema,
  weatherTransitionSchema,
} from "./schema";

export type WeatherSettings = z.infer<typeof weatherSettingsSchema>;
export type WeatherData = z.infer<typeof weatherDataSchema>;
export type WeatherDailySummary = z.infer<typeof weatherDailySummarySchema>;
export type WeatherHourlyPoint = z.infer<typeof weatherHourlyPointSchema>;
export type WeatherConditionKind = z.infer<typeof weatherConditionKindSchema>;
export type WeatherTransition = z.infer<typeof weatherTransitionSchema>;
export type WeatherModifier = z.infer<typeof weatherModifierSchema>;
export type WeatherDisplayCondition = z.infer<typeof weatherDisplayConditionSchema>;

// Display-only shapes derived inside the widget; they are not part of the WidgetData contract.
export type WeatherSunEventPoint = {
  time: string;
  event: "sunrise" | "sunset";
};

export type WeatherTimelinePoint =
  | { kind: "hourly"; point: WeatherHourlyPoint }
  | { event: WeatherSunEventPoint; kind: "sunEvent"; reference?: WeatherHourlyPoint };

export type WeatherInsight = {
  badge: string;
  label: string;
};
