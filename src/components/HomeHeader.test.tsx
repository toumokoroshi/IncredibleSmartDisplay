import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { HeaderStatus } from "../types/dashboard";
import { HomeHeader } from "./HomeHeader";

const healthy: HeaderStatus = { errorCount: 0, lastSyncedAt: "2026-05-31T07:55:00+09:00", online: true, refreshingCount: 0, staleCount: 0 };

describe("HomeHeader", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows only the clock and date while everything is up to date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-31T08:00:00+09:00"));
    render(<HomeHeader onRefreshClick={vi.fn()} status={healthy} />);

    expect(screen.getByText("08:00")).toBeInTheDocument();
    expect(screen.getByText("5月31日(日)")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText("08:01")).toBeInTheDocument();
  });

  it("reports outdated widgets, and the last sync only when offline", () => {
    const { rerender } = render(<HomeHeader onRefreshClick={vi.fn()} status={{ ...healthy, errorCount: 1, staleCount: 2 }} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^未更新 3件$/);

    rerender(<HomeHeader onRefreshClick={vi.fn()} status={{ ...healthy, online: false }} />);
    expect(screen.getByRole("status")).toHaveTextContent("オフライン最終更新 07:55");
  });

  it("calls refresh from the button", async () => {
    const onRefreshClick = vi.fn();
    render(<HomeHeader onRefreshClick={onRefreshClick} status={healthy} />);

    await userEvent.click(screen.getByRole("button", { name: "更新" }));
    expect(onRefreshClick).toHaveBeenCalledTimes(1);
  });
});
