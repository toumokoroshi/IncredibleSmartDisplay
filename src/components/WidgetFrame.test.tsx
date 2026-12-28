import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WidgetFrame } from "./WidgetFrame";

describe("WidgetFrame", () => {
  it("renders the title, icon, and children on success", () => {
    render(
      <WidgetFrame hasData icon={<span data-testid="icon" />} status="success" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.getByText("Widget Title")).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    expect(screen.getByText("Widget content")).toBeInTheDocument();
  });

  it("shows the loading state and hides children while loading", () => {
    render(
      <WidgetFrame hasData icon={<span />} status="loading" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.getByText("読み込み中")).toBeInTheDocument();
    expect(screen.queryByText("Widget content")).not.toBeInTheDocument();
  });

  it("shows the error state and hides children on error", () => {
    render(
      <WidgetFrame error={{ code: "NETWORK_ERROR", message: "Network unavailable" }} hasData={false} icon={<span />} status="error" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.getByText("Network unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Widget content")).not.toBeInTheDocument();
  });

  it("shows the empty state and hides children when isEmpty", () => {
    render(
      <WidgetFrame hasData icon={<span />} isEmpty status="success" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.getByText("表示できるデータがありません")).toBeInTheDocument();
    expect(screen.queryByText("Widget content")).not.toBeInTheDocument();
  });

  it("shows a stale badge by default when status is stale", () => {
    render(
      <WidgetFrame hasData icon={<span />} status="stale" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.getByText("更新遅延")).toBeInTheDocument();
    expect(screen.getByText("Widget content")).toBeInTheDocument();
  });

  it("uses headerExtra instead of the default stale badge when provided", () => {
    render(
      <WidgetFrame hasData headerExtra={<span>Custom extra</span>} icon={<span />} status="stale" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.getByText("Custom extra")).toBeInTheDocument();
    expect(screen.queryByText("更新遅延")).not.toBeInTheDocument();
  });

  it("drops the heading but still marks old data when showHeading is off", () => {
    render(
      <WidgetFrame hasData showHeading={false} status="stale" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.queryByText("Widget Title")).not.toBeInTheDocument();
    expect(screen.getByText("更新遅延")).toBeInTheDocument();
    expect(screen.getByText("Widget content")).toBeInTheDocument();
  });

  it("shows the error state instead of an empty card when offline without data", () => {
    render(<WidgetFrame hasData={false} showHeading={false} status="offline" title="Widget Title" />);

    expect(screen.getByText("データを取得できません")).toBeInTheDocument();
  });

  it("does not render children when hasData is false even on success", () => {
    render(
      <WidgetFrame hasData={false} icon={<span />} status="success" title="Widget Title">
        <p>Widget content</p>
      </WidgetFrame>,
    );

    expect(screen.queryByText("Widget content")).not.toBeInTheDocument();
  });
});
