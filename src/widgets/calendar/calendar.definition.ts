import { createCalendarService } from "../../services/calendar/calendarService";
import { CalendarWidget } from "./CalendarWidget";
import { calendarDataSchema, calendarSettingsSchema } from "./schema";

export const calendarDefinition = {
  type: "calendar",
  component: CalendarWidget,
  settingsSchema: calendarSettingsSchema,
  createService: createCalendarService,
  cacheTtlHours: 24,
  dataSchema: calendarDataSchema,
  isEmpty: () => false,
  detailDisplayMode: "calendar",
  refreshAtMidnight: true,
} as const;
