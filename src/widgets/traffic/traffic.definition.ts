import { createTrafficService } from "../../services/traffic/trafficService";
import { TrafficWidget } from "./TrafficWidget";
import { trafficDataSchema, trafficSettingsSchema } from "./schema";
import type { TrafficData } from "./types";

export const trafficDefinition = {
  type: "traffic",
  component: TrafficWidget,
  settingsSchema: trafficSettingsSchema,
  createService: createTrafficService,
  cacheTtlHours: 1,
  dataSchema: trafficDataSchema,
  isEmpty: (data: TrafficData) => data.lines.length === 0,
  // Generated and fetched every 5 minutes each, so healthy data stays under about 10 minutes old.
  freshness: {
    getGeneratedAt: (data: TrafficData) => data.generatedAt ?? data.updatedAt,
    maxAgeMinutes: 20,
  },
  detailDisplayMode: "traffic",
} as const;
