import type { ReactNode } from "react";

import { Card } from "./Card";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";
import { StaleBadge } from "./StaleBadge";
import type { WidgetError, WidgetStatus } from "../types/widget";

const defaultHeaderRowClassName = "shrink-0 flex items-start justify-between gap-3";
const defaultHeadingClassName = "widget-heading flex items-center gap-3";
const defaultTitleClassName = "text-lg uppercase tracking-[0.2em] text-ink-muted";

export function WidgetFrame({
  cardClassName = "",
  cardPaddingClassName,
  children,
  error,
  hasData,
  headerExtra,
  headerRowClassName = defaultHeaderRowClassName,
  headingClassName = defaultHeadingClassName,
  icon,
  isEmpty = false,
  showHeading = true,
  showStaleBadge = true,
  status,
  title,
  titleClassName = defaultTitleClassName,
}: {
  cardClassName?: string;
  cardPaddingClassName?: string;
  children?: ReactNode;
  error?: WidgetError;
  hasData: boolean;
  headerExtra?: ReactNode;
  headerRowClassName?: string;
  headingClassName?: string;
  icon?: ReactNode;
  isEmpty?: boolean;
  // Home cards explain themselves through their layout, so they drop the heading row.
  showHeading?: boolean;
  // Turn off only when the content itself says the data is old.
  showStaleBadge?: boolean;
  status: WidgetStatus;
  title: string;
  titleClassName?: string;
}) {
  const staleBadge = status === "stale" && showStaleBadge ? <StaleBadge /> : null;
  const isFailed = status === "error" || (status === "offline" && !hasData);

  return (
    <Card className={cardClassName} paddingClassName={cardPaddingClassName}>
      {showHeading ? (
        <div className={headerRowClassName}>
          <div className={headingClassName}>
            <span className="widget-heading-icon">{icon}</span>
            <p className={titleClassName}>{title}</p>
          </div>
          {headerExtra ?? staleBadge}
        </div>
      ) : staleBadge ? (
        <div className="absolute right-4 top-4 z-[1]">{staleBadge}</div>
      ) : null}
      {status === "loading" ? <LoadingState /> : null}
      {isFailed ? <ErrorState error={error} /> : null}
      {isEmpty && !isFailed ? <EmptyState /> : null}
      {hasData && !isFailed && status !== "loading" && !isEmpty ? children : null}
    </Card>
  );
}
