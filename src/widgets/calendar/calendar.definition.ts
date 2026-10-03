import { createCalendarService } from "../../services/calendar/calendarService";
import { CalendarWidget } from "./CalendarWidget";
import { calendarDataSchema, calendarSettingsSchema } from "./schema";
import type { CalendarData } from "./types";

export const calendarDefinition = {
  type: "calendar",
  component: CalendarWidget,
  settingsSchema: calendarSettingsSchema,
  createService: createCalendarService,
  fallbackArea: "main-right",
  defaultRefreshIntervalSec: 600,
  cacheTtlHours: 24,
  validateData: (data: unknown): data is CalendarData => calendarDataSchema.safeParse(data).success,
  isEmpty: () => false,
  detailDisplayMode: "calendar",
  refreshAtMidnight: true,
} as const;
