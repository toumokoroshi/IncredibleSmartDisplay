import { celsius } from "./weatherFormatters";

// The unit is always there, but small, so that the number stays the thing one reads.
export function Temperature({ className = "", value }: { className?: string; value?: number }) {
  return (
    <p className={`whitespace-nowrap ${className}`}>
      {value === undefined ? "--" : Math.round(value)}
      <span className="temperature-unit">{celsius}</span>
    </p>
  );
}
