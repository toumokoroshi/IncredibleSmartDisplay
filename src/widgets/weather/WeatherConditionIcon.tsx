import { Play } from "lucide-react";

import type { WeatherDisplayCondition } from "./types";
import { formatConditionLabel, getMeteoconsIconName } from "./weatherConditionDisplay";
import { animatedMeteoconsBaseUrl, staticMeteoconsBaseUrl } from "./weatherIcons";

// "Clear, then rain" is two icons with an arrow between them; "clear with occasional rain" is two overlapping icons.
export function WeatherConditionIcon({ animated = false, condition, size }: { animated?: boolean; condition: WeatherDisplayCondition; size: number }) {
  const { isDaytime, kind, secondaryKind, transition } = condition;
  const label = formatConditionLabel(condition);
  const primary = <WeatherIconImage animated={animated} iconName={getMeteoconsIconName(kind, isDaytime)} label={label} size={size} />;

  if (transition === "stable" || secondaryKind === undefined) {
    return primary;
  }

  const isSequence = transition === "then";
  return (
    <div className="flex shrink-0 items-center">
      {primary}
      {isSequence ? <Play aria-hidden="true" className="mx-0.5 shrink-0 text-ink-muted" fill="currentColor" size={18} strokeWidth={0} /> : null}
      <div style={isSequence ? undefined : { marginLeft: size * -0.3 }}>
        <WeatherIconImage animated={animated} iconName={getMeteoconsIconName(secondaryKind, isDaytime)} label="" size={size} />
      </div>
    </div>
  );
}

export function WeatherIconImage({ animated = false, iconName, label, size }: { animated?: boolean; iconName: string; label: string; size: number }) {
  return (
    <img
      alt={label}
      height={size}
      src={`${animated ? animatedMeteoconsBaseUrl : staticMeteoconsBaseUrl}/${iconName}.svg`}
      style={{ height: size, maxWidth: "none", width: size }}
      width={size}
    />
  );
}
