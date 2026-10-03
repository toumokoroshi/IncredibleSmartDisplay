import { z } from "zod";

import { isoDateTimeStringSchema } from "../../utils/schemaPrimitives";

// Single source of the Calendar contracts: types in ./types are inferred from these schemas,
// and the service and cache restore validate against them.

const calendarBaseSettingsSchema = z.object({
  daysAhead: z.number().int().nonnegative(),
  maxTodayEvents: z.number().int().nonnegative(),
  maxTomorrowEvents: z.number().int().nonnegative(),
  showAllDayEvents: z.boolean(),
});

export const calendarSettingsSchema = z.discriminatedUnion("provider", [
  calendarBaseSettingsSchema.extend({
    provider: z.literal("localDate"),
  }),
  calendarBaseSettingsSchema.extend({
    cacheBusterIntervalSec: z.number().int().positive().optional(),
    provider: z.literal("staticJson"),
    url: z.string().min(1),
  }),
]);

export const calendarDataSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      startsAt: isoDateTimeStringSchema,
      endsAt: isoDateTimeStringSchema.optional(),
      isAllDay: z.boolean().optional(),
      calendarName: z.string().optional(),
      location: z.string().optional(),
    }),
  ),
});
