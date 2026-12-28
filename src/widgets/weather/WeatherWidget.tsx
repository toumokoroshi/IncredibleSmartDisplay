import { WidgetFrame } from "../../components/WidgetFrame";
import type { WidgetProps } from "../../types/widget";
import type { WeatherData, WeatherSettings } from "./types";
import { WeatherDetail } from "./WeatherDetail";
import { WeatherHome } from "./WeatherHome";

export function WeatherWidget({ config, data, error, isEmpty, isHighlighted, status }: WidgetProps<WeatherSettings, WeatherData>) {
  if (!isHighlighted) {
    return <WeatherHome config={config} data={data} error={error} isEmpty={isEmpty} status={status} />;
  }

  if (data === undefined || isEmpty || status === "error" || status === "loading") {
    return (
      <div className="h-full pt-20">
        <WidgetFrame error={error} hasData={false} isEmpty={isEmpty} showHeading={false} status={status} title={config.title} />
      </div>
    );
  }

  return <WeatherDetail data={data} isStale={status === "stale"} />;
}
