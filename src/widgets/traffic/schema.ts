import { z } from "zod";

import { isoDateTimeStringSchema } from "../../utils/schemaPrimitives";

// Single source of the Traffic contracts: types in ./types are inferred from these schemas,
// and the service and cache restore validate against them.

export const trafficLineConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  operator: z.string().optional(),
  displayName: z.string().optional(),
  priority: z.number().int().optional(),
});

export const trafficSettingsSchema = z.object({
  provider: z.literal("staticJson"),
  url: z.string().min(1),
  cacheBusterIntervalSec: z.number().int().positive().optional(),
  lines: z.array(trafficLineConfigSchema).optional(),
  maxItems: z.number().int().positive(),
  showLineUpdatedAt: z.boolean(),
  // Local overrides let a kiosk device customize registered lines while the app remains statically hosted.
  allowLocalOverride: z.boolean(),
});

export const trafficLineStatusSchema = z.enum(["normal", "delayed", "partiallyDelayed", "suspended", "unknown"]);

export const trafficLineDataSchema = z.object({
  id: z.string(),
  name: z.string(),
  operator: z.string().optional(),
  status: trafficLineStatusSchema,
  updatedAt: isoDateTimeStringSchema,
  delayMinutes: z.number().optional(),
  statusText: z.string().optional(),
  detail: z.string().optional(),
  reason: z.string().optional(),
  recoveryEstimate: z.string().optional(),
  alternateTransport: z.string().optional(),
});

export const trafficDataSchema = z.object({
  generatedAt: isoDateTimeStringSchema.optional(),
  lines: z.array(trafficLineDataSchema),
  updatedAt: isoDateTimeStringSchema,
});
