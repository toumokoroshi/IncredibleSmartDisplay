import { WidgetFrame } from "../../components/WidgetFrame";
import { useNow } from "../../hooks/useNow";
import type { WidgetProps } from "../../types/widget";
import { formatMonthTitle, getDaysInMonth, isSameDay, shortWeekdayLabels, startOfDay } from "../../utils/date";
import type { CalendarData, CalendarSettings } from "./types";

export function CalendarWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<CalendarSettings, CalendarData>) {
  const now = useNow();

  if (isHighlighted && data !== undefined && !isEmpty && status !== "error" && status !== "loading") {
    return <CalendarDetail now={now} />;
  }

  const frame = (
    <WidgetFrame cardPaddingClassName="p-0" error={error} hasData={data !== undefined} isEmpty={isEmpty} showHeading={false} status={status} title={config.title}>
      <MonthGrid className="calendar-home h-full px-[22px] py-5 text-[25px]" month={now} now={now} todayClassName="h-12 w-12" weekdayClassName="text-[19px]" />
    </WidgetFrame>
  );
  return isHighlighted ? <div className="h-full pt-20">{frame}</div> : frame;
}

// This month large, the next two beside it.
function CalendarDetail({ now }: { now: Date }) {
  const [thisMonth, ...nextMonths] = [0, 1, 2].map((offset) => new Date(now.getFullYear(), now.getMonth() + offset, 1)) as [Date, Date, Date];

  return (
    <div className="widget-detail-root calendar-detail-root grid h-full grid-cols-[minmax(0,1fr)_468px] grid-rows-2 gap-4 pt-20">
      <section className="widget-detail-primary calendar-detail-month row-span-2 grid min-h-0 grid-rows-[auto_minmax(0,1fr)] rounded-[var(--radius-card)] bg-surface px-12 pb-9 pt-10">
        <h2 className="pl-6 text-[60px] leading-[1.25] tracking-[-0.02em]">{`${thisMonth.getMonth() + 1}月`}</h2>
        <MonthGrid className="text-[42px]" month={thisMonth} now={now} todayClassName="h-[84px] w-[84px]" weekdayClassName="text-[26px]" />
      </section>
      {nextMonths.map((month) => (
        <section key={month.getTime()} className="widget-detail-secondary calendar-detail-next-month grid min-h-0 grid-rows-[auto_minmax(0,1fr)] rounded-[var(--radius-card)] bg-surface px-10 pb-7 pt-8">
          <h2 className="pl-3 text-[30px] leading-[1.25]">{`${month.getMonth() + 1}月`}</h2>
          <MonthGrid className="text-[23px]" month={month} now={now} todayClassName="" weekdayClassName="text-[17px]" />
        </section>
      ))}
    </div>
  );
}

function MonthGrid({ className, month, now, todayClassName, weekdayClassName }: { className: string; month: Date; now: Date; todayClassName: string; weekdayClassName: string }) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const today = startOfDay(now);

  return (
    <div className={`grid min-h-0 grid-cols-7 items-center justify-items-center leading-none ${className}`} style={{ gridAutoRows: "minmax(0, 1fr)" }} role="group" aria-label={formatMonthTitle(month)}>
      {shortWeekdayLabels.map((label) => (
        <span key={label} className={`text-ink-muted ${weekdayClassName}`}>
          {label}
        </span>
      ))}
      {Array.from({ length: getDaysInMonth(month) }, (_, index) => {
        const date = new Date(year, monthIndex, index + 1);
        const isToday = isSameDay(date, today);
        const tone = isToday ? `bg-accent font-semibold text-on-accent ${todayClassName}` : date < today ? "text-ink-muted" : "text-ink";

        return (
          <span key={index} aria-current={isToday ? "date" : undefined} className={`grid place-items-center rounded-full ${tone}`} style={index === 0 ? { gridColumnStart: date.getDay() + 1 } : undefined}>
            {index + 1}
          </span>
        );
      })}
    </div>
  );
}
