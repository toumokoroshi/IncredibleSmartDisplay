import { useState } from "react";

import { MaterialSymbolIcon } from "../../components/MaterialSymbolIcon";
import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import { addDays, formatMonthTitle, formatShortWeekdayLabel, getDaysInMonth, isSameDay, shortWeekdayLabels, startOfDay } from "../../utils/date";
import { formatEventTime, formatRelativeStart, getEventsForDay, getMonthDays, getNextEvent } from "./calendarEvents";
import type { CalendarEvent } from "./calendarEvents";
import type { WidgetProps } from "../../types/widget";
import type { CalendarData, CalendarSettings } from "./types";

type CalendarViewMode = "week" | "month";

function formatDayName(date: Date) {
  return formatShortWeekdayLabel(date);
}

function formatDayNumber(date: Date) {
  return String(date.getDate());
}

function formatShortDate(date: Date) {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function CalendarWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<CalendarSettings, CalendarData>) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>("week");
  const now = useNow();

  if (!isHighlighted) {
    return (
      <WidgetFrame cardPaddingClassName="p-0" error={error} hasData={data !== undefined} isEmpty={isEmpty} showHeading={false} status={status} title={config.title}>
        <CalendarHome now={now} />
      </WidgetFrame>
    );
  }

  return (
    <WidgetFrame
      cardClassName="flex flex-col"
      error={error}
      hasData={data !== undefined}
      headerRowClassName="flex items-start justify-between gap-3"
      headingClassName="widget-heading flex min-w-0 items-center gap-3"
      icon={<MaterialSymbolIcon name="calendar_month" />}
      isEmpty={isEmpty}
      status={status}
      title={config.title}
      titleClassName="truncate text-lg uppercase tracking-[0.2em] text-ink-muted"
    >
      {data ? <CalendarDetail data={data} now={now} viewMode={viewMode} onViewModeChange={setViewMode} /> : null}
    </WidgetFrame>
  );
}

function CalendarHome({ now }: { now: Date }) {
  const leadingBlanks = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const today = now.getDate();

  return (
    <div className="calendar-home grid h-full grid-cols-7 items-center justify-items-center px-[22px] py-5 text-[25px] leading-none" style={{ gridAutoRows: "1fr" }} role="group" aria-label={formatMonthTitle(now)}>
      {shortWeekdayLabels.map((label) => (
        <span key={label} className="text-[19px] text-ink-muted">
          {label}
        </span>
      ))}
      {Array.from({ length: getDaysInMonth(now) }, (_, index) => {
        const day = index + 1;
        const tone = day === today ? "h-12 w-12 bg-accent font-semibold text-on-accent" : day < today ? "text-ink-muted" : "text-ink";

        return (
          <span key={day} aria-current={day === today ? "date" : undefined} className={`grid place-items-center rounded-full ${tone}`} style={day === 1 ? { gridColumnStart: leadingBlanks + 1 } : undefined}>
            {day}
          </span>
        );
      })}
    </div>
  );
}

function CalendarDetail({
  data,
  now,
  onViewModeChange,
  viewMode,
}: {
  data: CalendarData;
  now: Date;
  onViewModeChange: (mode: CalendarViewMode) => void;
  viewMode: CalendarViewMode;
}) {
  const nextEvent = getNextEvent(data.items, now);
  const todayEvents = getEventsForDay(data.items, now);
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(startOfDay(now), index));

  // Week and Month are Calendar-internal view modes so Dashboard display modes, registry entries, and future commands stay centered on one Calendar widget.
  return (
    <div className="widget-detail-root calendar-detail-root mt-3 grid min-h-0 flex-1 grid-rows-[52px_minmax(0,1fr)] gap-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-ink-muted">今日と今週</p>
          <p className="mt-1 truncate text-base font-semibold text-ink-muted">{formatMonthTitle(now)}</p>
        </div>
        <div className="inline-flex min-h-11 rounded-full border border-[color:var(--panel-stroke)] bg-control p-1" aria-label="カレンダー表示切替">
          <button
            type="button"
            className={viewMode === "week" ? "rounded-full bg-surface-raised px-4 text-sm font-bold text-accent shadow-sm" : "rounded-full px-4 text-sm font-bold text-ink-muted"}
            onClick={() => onViewModeChange("week")}
          >
            週
          </button>
          <button
            type="button"
            className={viewMode === "month" ? "rounded-full bg-surface-raised px-4 text-sm font-bold text-accent shadow-sm" : "rounded-full px-4 text-sm font-bold text-ink-muted"}
            onClick={() => onViewModeChange("month")}
          >
            月
          </button>
        </div>
      </div>
      {viewMode === "week" ? <CalendarWeekView data={data} nextEvent={nextEvent} now={now} todayEvents={todayEvents} weekDays={weekDays} /> : <CalendarMonthView data={data} nextEvent={nextEvent} now={now} />}
    </div>
  );
}

function CalendarWeekView({
  data,
  nextEvent,
  now,
  todayEvents,
  weekDays,
}: {
  data: CalendarData;
  nextEvent?: CalendarEvent;
  now: Date;
  todayEvents: CalendarEvent[];
  weekDays: Date[];
}) {
  return (
    <div className="grid min-h-0 grid-rows-[150px_minmax(0,1fr)] gap-3">
      <div className="grid min-h-0 grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-3">
        <section className="widget-detail-primary calendar-detail-next grid min-h-0 content-center overflow-hidden rounded-lg border border-line bg-surface-sunken p-4">
          {nextEvent ? (
            <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center gap-4">
              <div className="grid min-h-[118px] place-items-center rounded-lg bg-accent-soft text-center text-accent">
                <div>
                  <strong className="block text-[34px] leading-none">{formatEventTime(nextEvent)}</strong>
                  <span className="mt-2 block text-sm font-bold">{formatRelativeStart(nextEvent, now)}</span>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">次の予定</p>
                <h3 className="mt-2 truncate text-[30px] font-bold leading-tight text-ink">{nextEvent.title}</h3>
                <p className="mt-2 truncate text-base font-semibold text-ink-muted">{nextEvent.calendarName ?? "カレンダー"}</p>
              </div>
            </div>
          ) : (
            <TodayDatePanel now={now} />
          )}
        </section>
        <section className="widget-detail-secondary calendar-detail-summary grid min-h-0 grid-cols-3 gap-2 rounded-lg border border-line bg-surface-sunken p-3">
          <Metric label="今日" value={String(todayEvents.length)} note="件の予定" />
          <Metric label="次の予定まで" value={nextEvent ? formatEventTime(nextEvent) : "--"} note="次の確定予定" />
          <Metric label="今週" value={String(data.items.length)} note="表示中の件数" />
        </section>
      </div>
      <section className="widget-detail-list calendar-detail-week grid min-h-0 grid-cols-7 gap-2 overflow-hidden">
        {weekDays.map((day) => (
          <WeekDayColumn key={day.toISOString()} date={day} events={getEventsForDay(data.items, day)} today={isSameDay(day, now)} />
        ))}
      </section>
    </div>
  );
}

function TodayDatePanel({ now }: { now: Date }) {
  const tomorrow = addDays(now, 1);

  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center gap-4">
      <div className="grid min-h-[118px] place-items-center rounded-lg bg-accent-soft text-center text-accent">
        <div>
          <strong className="block text-[34px] leading-none">{formatDayNumber(now)}</strong>
          <span className="mt-2 block text-sm font-bold">{formatDayName(now)}</span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">今日</p>
        <h3 className="mt-2 truncate text-[30px] font-bold leading-tight text-ink">{formatShortDate(now)}</h3>
        <p className="mt-2 truncate text-base font-semibold text-ink-muted">{`明日: ${formatShortDate(tomorrow)}(${formatDayName(tomorrow)})`}</p>
      </div>
    </div>
  );
}

function CalendarMonthView({ data, nextEvent, now }: { data: CalendarData; nextEvent?: CalendarEvent; now: Date }) {
  const monthDays = getMonthDays(now);
  const selectedDayEvents = getEventsForDay(data.items, now);

  return (
    <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_320px] gap-3">
      <section className="widget-detail-list calendar-detail-month grid min-h-0 grid-rows-[32px_minmax(0,1fr)] gap-2 rounded-lg border border-line bg-surface-sunken p-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-ink-muted">{formatMonthTitle(now)}</p>
          <p className="text-sm font-semibold text-ink-muted">選択日をハイライト表示</p>
        </div>
        <div className="grid min-h-0 grid-cols-7 grid-rows-[24px_repeat(5,minmax(0,1fr))] gap-1.5">
          {["月", "火", "水", "木", "金", "土", "日"].map((label) => (
            <p key={label} className="text-center text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted">
              {label}
            </p>
          ))}
          {monthDays.map((day) => (
            <MonthDayCell key={day.toISOString()} date={day} events={getEventsForDay(data.items, day)} muted={day.getMonth() !== now.getMonth()} today={isSameDay(day, now)} />
          ))}
        </div>
      </section>
      <aside className="widget-detail-secondary calendar-detail-selected-day grid min-h-0 grid-rows-[32px_126px_minmax(0,1fr)] gap-2 rounded-lg border border-line bg-surface-sunken p-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-ink-muted">選択した日</p>
          <p className="text-sm font-semibold text-ink-muted">{formatDayName(now)}</p>
        </div>
        <section className="grid content-center rounded-lg bg-accent-soft p-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">今日</p>
          <p className="mt-2 text-[32px] font-bold leading-none text-ink">{formatShortDate(now)}</p>
          <p className="mt-2 truncate text-sm font-semibold text-ink-soft">{nextEvent ? `次は ${formatEventTime(nextEvent)}` : "今後の予定はありません"}</p>
        </section>
        <div className="grid min-h-0 content-start gap-2 overflow-hidden">
          {selectedDayEvents.slice(0, 5).map((event) => (
            <section key={event.id} className="rounded-lg bg-surface-raised px-3 py-2">
              <time className="text-sm font-bold text-accent">{formatEventTime(event)}</time>
              <p className="mt-1 truncate text-base font-semibold text-ink">{event.title}</p>
            </section>
          ))}
        </div>
      </aside>
    </div>
  );
}

function Metric({ label, note, value }: { label: string; note: string; value: string }) {
  return (
    <div className="grid min-w-0 content-center rounded-lg bg-surface-raised p-3">
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</span>
      <strong className="mt-2 truncate text-[28px] font-bold leading-none text-ink">{value}</strong>
      <p className="mt-2 truncate text-sm font-semibold text-ink-muted">{note}</p>
    </div>
  );
}

function WeekDayColumn({ date, events, today }: { date: Date; events: CalendarEvent[]; today: boolean }) {
  return (
    <article className="grid min-h-0 grid-rows-[56px_minmax(0,1fr)] overflow-hidden rounded-lg border border-line bg-surface-sunken">
      <header className={today ? "grid content-center border-b border-line bg-accent-soft px-3" : "grid content-center border-b border-line bg-surface-raised px-3"}>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-muted">{formatDayName(date)}</p>
        <p className="mt-0.5 text-xl font-bold text-ink">{formatDayNumber(date)}</p>
      </header>
      <div className="grid min-h-0 content-start gap-2 overflow-hidden p-2">
        {events.slice(0, 3).map((event) => (
          <EventChip key={event.id} event={event} />
        ))}
        {events.length > 3 ? <p className="rounded-full bg-control px-2 py-1 text-center text-xs font-bold text-ink-muted">{`他${events.length - 3}件`}</p> : null}
      </div>
    </article>
  );
}

function EventChip({ event }: { event: CalendarEvent }) {
  const tone = event.calendarName === "Family" ? "border-amber-500" : event.calendarName === "Home" ? "border-green-600" : "border-blue-600";

  return (
    <section className={`min-w-0 rounded-lg border-l-4 ${tone} bg-surface-raised px-2 py-2`}>
      <time className="text-xs font-bold text-accent">{formatEventTime(event)}</time>
      <p className="mt-1 truncate text-sm font-semibold text-ink">{event.title}</p>
    </section>
  );
}

function MonthDayCell({ date, events, muted, today }: { date: Date; events: CalendarEvent[]; muted: boolean; today: boolean }) {
  return (
    <section className={`${today ? "outline-2 outline-accent-strong/40 outline" : ""} ${muted ? "opacity-40" : ""} min-w-0 overflow-hidden rounded-lg bg-surface-raised p-1.5`}>
      <p className="text-sm font-bold text-ink-soft">{formatDayNumber(date)}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {events.slice(0, 4).map((event) => (
          <span key={event.id} className={event.calendarName === "Family" ? "h-2 w-2 rounded-full bg-amber-500" : event.calendarName === "Home" ? "h-2 w-2 rounded-full bg-green-600" : "h-2 w-2 rounded-full bg-blue-600"} />
        ))}
      </div>
      {events.length > 0 ? <p className="mt-1 truncate text-[11px] font-semibold text-ink-muted">{events.length}件</p> : null}
    </section>
  );
}
