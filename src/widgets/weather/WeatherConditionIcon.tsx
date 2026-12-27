import type { WeatherDisplayCondition } from "./types";
import { formatConditionLabel, getKindLabel, getMeteoconsIconName } from "./weatherConditionDisplay";
import { animatedMeteoconsBaseUrl, staticMeteoconsBaseUrl } from "./weatherIcons";

export function WeatherConditionIcon({ animated = false, condition, size }: { animated?: boolean; condition: WeatherDisplayCondition; size: number }) {
  const primaryIconName = getMeteoconsIconName(condition.kind, condition.isDaytime);
  const secondaryKind = condition.secondaryKind;
  const secondaryIconName = secondaryKind ? getMeteoconsIconName(secondaryKind, condition.isDaytime) : undefined;

  if (condition.transition === "stable" || secondaryKind === undefined || !secondaryIconName) {
    return <WeatherIconImage animated={animated} iconName={primaryIconName} label={condition.label} size={size} />;
  }

  if (condition.transition === "then") {
    return (
      <div className="flex items-center gap-1" aria-label={formatConditionLabel(condition)}>
        <WeatherIconImage animated={animated} iconName={primaryIconName} label={condition.label} size={Math.round(size * 0.7)} />
        <span className="text-xl font-semibold text-ink-muted">-&gt;</span>
        <WeatherIconImage animated={animated} iconName={secondaryIconName} label={getKindLabel(secondaryKind)} size={Math.round(size * 0.7)} />
      </div>
    );
  }

  return (
    <div className="relative" aria-label={formatConditionLabel(condition)}>
      <WeatherIconImage animated={animated} iconName={primaryIconName} label={condition.label} size={size} />
      <div className="absolute -bottom-1 -right-2 rounded-full bg-surface-raised/90 p-1 shadow-sm">
        <WeatherIconImage animated={animated} iconName={secondaryIconName} label={getKindLabel(secondaryKind)} size={Math.round(size * 0.44)} />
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
      style={{ height: size, width: size }}
      width={size}
    />
  );
}
