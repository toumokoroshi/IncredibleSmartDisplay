import type { z } from "zod";

import type { trafficDataSchema, trafficLineConfigSchema, trafficLineDataSchema, trafficLineStatusSchema, trafficSettingsSchema } from "./schema";

export type TrafficLineConfig = z.infer<typeof trafficLineConfigSchema>;
export type TrafficSettings = z.infer<typeof trafficSettingsSchema>;
export type TrafficLineStatus = z.infer<typeof trafficLineStatusSchema>;
export type TrafficLineData = z.infer<typeof trafficLineDataSchema>;
export type TrafficData = z.infer<typeof trafficDataSchema>;
