import type { z } from "zod";

import type { calendarDataSchema, calendarSettingsSchema } from "./schema";

export type CalendarSettings = z.infer<typeof calendarSettingsSchema>;
export type CalendarData = z.infer<typeof calendarDataSchema>;
