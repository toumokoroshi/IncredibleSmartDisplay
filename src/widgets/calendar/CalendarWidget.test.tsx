import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WidgetConfig } from "../../types/widget";
import { CalendarWidget } from "./CalendarWidget";
import type { CalendarSettings } from "./types";

const calendarConfig: WidgetConfig<CalendarSettings> = {
  enabled: true,
  id: "calendar-main",
  order: 2,
  refreshIntervalSec: 600,
  settings: {
    daysAhead: 7,
    maxTodayEvents: 0,
    maxTomorrowEvents: 0,
    provider: "localDate",
    showAllDayEvents: false,
  },
  title: "Calendar",
  type: "calendar",
};

describe("CalendarWidget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-31T08:00:00.000+09:00"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows this month with today marked on the home screen", () => {
    render(<CalendarWidget config={calendarConfig} data={{ items: [] }} isEmpty={false} status="success" />);

    const month = screen.getByRole("group", { name: "2026年5月" });
    expect(within(month).getByText("31")).toHaveAttribute("aria-current", "date");
    // 1 May 2026 is a Friday, the sixth column of a week starting on Sunday.
    expect(within(month).getByText("1")).toHaveStyle({ gridColumnStart: "6" });
    expect(screen.queryByText("Calendar")).not.toBeInTheDocument();
  });

  it("keeps the highlighted detail layout useful without private calendar data", () => {
    render(<CalendarWidget config={calendarConfig} data={{ items: [] }} isEmpty={false} isHighlighted status="success" />);

    expect(screen.getByText("今日と今週")).toBeInTheDocument();
    expect(screen.getByText("5月31日")).toBeInTheDocument();
    expect(screen.getByText("明日: 6月1日(月)")).toBeInTheDocument();
    expect(screen.queryByText("今後の予定はありません")).not.toBeInTheDocument();
  });

  it("shows reauthentication inside the dashboard for private access errors", () => {
    render(<CalendarWidget config={calendarConfig} error={{ code: "AUTH_ERROR", message: "Reauthentication required", retryable: false }} isEmpty={false} status="error" />);

    expect(screen.getByText("再認証が必要です")).toBeInTheDocument();
    expect(screen.getByText("認証が戻るまで表示できません")).toBeInTheDocument();
  });
});
