import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { HeaderBar } from "./HeaderBar";

describe("HeaderBar", () => {
  it("says nothing about the connection while everything is up to date", () => {
    render(<HeaderBar onHomeClick={vi.fn()} onRefreshClick={vi.fn()} status={{ errorCount: 0, lastSyncedAt: "2026-05-21T09:00:00.000Z", online: true, refreshingCount: 1, staleCount: 0 }} />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("counts what is out of date", () => {
    render(<HeaderBar onHomeClick={vi.fn()} onRefreshClick={vi.fn()} status={{ errorCount: 2, online: true, refreshingCount: 0, staleCount: 3 }} />);

    expect(screen.getByRole("status")).toHaveTextContent("未更新 5件");
  });

  it("shows the offline state and offers the way home and a refresh", async () => {
    const onHomeClick = vi.fn();
    const onRefreshClick = vi.fn();
    render(<HeaderBar onHomeClick={onHomeClick} onRefreshClick={onRefreshClick} status={{ errorCount: 0, online: false, refreshingCount: 0, staleCount: 0 }} />);

    expect(screen.getByRole("status")).toHaveTextContent("オフライン");

    await userEvent.click(screen.getByRole("button", { name: "ホーム" }));
    expect(onHomeClick).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "更新" }));
    expect(onRefreshClick).toHaveBeenCalledTimes(1);
  });

  it("advances the clock without an external re-render trigger", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-31T08:00:00.000+09:00"));

    try {
      render(
        <HeaderBar
          onHomeClick={vi.fn()}
          onRefreshClick={vi.fn()}
          status={{
            errorCount: 0,
            online: true,
            refreshingCount: 0,
            staleCount: 0,
          }}
        />,
      );

      expect(screen.getByText("08:00")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(60_000);
      });

      expect(screen.getByText("08:01")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
