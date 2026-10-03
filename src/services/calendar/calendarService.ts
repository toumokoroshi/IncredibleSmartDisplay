import type { WidgetService } from "../../types/widget";
import { fetchStaticJson } from "../jsonProvider";
import { calendarDataSchema } from "../../widgets/calendar/schema";
import type { CalendarData, CalendarSettings } from "../../widgets/calendar";

function startOfDay(date: Date) {
  const nextDate = new Date(date);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function addDays(date: Date, days: number) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

function isSameDay(left: Date, right: Date) {
  return startOfDay(left).getTime() === startOfDay(right).getTime();
}

function applyCalendarSettings(data: CalendarData, settings: CalendarSettings): CalendarData {
  const today = startOfDay(new Date());
  const lastVisibleDay = addDays(today, settings.daysAhead);

  const tomorrow = addDays(today, 1);
  const countByDay = new Map<string, number>();
  const items = data.items
    .filter((item) => settings.showAllDayEvents || item.isAllDay !== true)
    .filter((item) => {
      const eventDay = startOfDay(new Date(item.startsAt));
      return eventDay.getTime() >= today.getTime() && eventDay.getTime() <= lastVisibleDay.getTime();
    })
    .sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime())
    .filter((item) => {
      const startsAt = new Date(item.startsAt);
      const maxItems = isSameDay(startsAt, today) ? settings.maxTodayEvents : isSameDay(startsAt, tomorrow) ? settings.maxTomorrowEvents : Number.POSITIVE_INFINITY;
      const key = startOfDay(startsAt).toISOString();
      const currentCount = countByDay.get(key) ?? 0;
      countByDay.set(key, currentCount + 1);
      return currentCount < maxItems;
    });

  return { items };
}

async function fetchStaticJsonCalendar(settings: Extract<CalendarSettings, { provider: "staticJson" }>) {
  const payload = await fetchStaticJson({
    cacheBusterIntervalSec: settings.cacheBusterIntervalSec,
    failureMessagePrefix: "Failed to fetch calendar JSON",
    invalidMessage: "Invalid calendar JSON",
    url: settings.url,
    validate: (value): value is CalendarData => calendarDataSchema.safeParse(value).success,
  });

  return applyCalendarSettings(payload, settings);
}

export function createCalendarService(): WidgetService<CalendarSettings, CalendarData> {
  return {
    async fetch(settings) {
      if (settings.provider === "localDate") {
        return { items: [] };
      }

      return fetchStaticJsonCalendar(settings);
    },
  };
}
