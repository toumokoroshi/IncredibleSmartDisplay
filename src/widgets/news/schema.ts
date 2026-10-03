import { z } from "zod";

import { isoDateTimeStringSchema } from "../../utils/schemaPrimitives";

// Single source of the News contracts: types in ./types are inferred from these schemas,
// and the service and cache restore validate against them.

export const newsSettingsSchema = z.object({
  provider: z.literal("staticJson"),
  url: z.string().min(1),
  cacheBusterIntervalSec: z.number().int().positive().optional(),
  maxItems: z.number().int().positive(),
  showPublishedAt: z.boolean(),
  showSource: z.boolean(),
});

export const newsItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string().optional(),
  category: z.string().optional(),
  priority: z.enum(["top", "normal"]).optional(),
  source: z.string().optional(),
  publishedAt: isoDateTimeStringSchema.optional(),
});

export const newsDataSchema = z.object({
  generatedAt: isoDateTimeStringSchema.optional(),
  items: z.array(newsItemSchema),
});
