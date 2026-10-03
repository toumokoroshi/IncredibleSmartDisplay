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
  detailDisplayMode: "traffic",
} as const;
