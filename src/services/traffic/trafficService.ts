import type { WidgetService } from "../../types/widget";
import { fetchStaticJson } from "../jsonProvider";
import { isIsoDateTimeString, optionalIsoDateTimeString, optionalString } from "../validationGuards";
import type { TrafficData, TrafficLineData, TrafficSettings } from "../../widgets/traffic";

const statusOrder: Record<TrafficLineData["status"], number> = {
  suspended: 0,
  delayed: 1,
  partiallyDelayed: 2,
  unknown: 3,
  normal: 4,
};

function prepareTrafficLines(lines: TrafficLineData[], settings: TrafficSettings) {
  const configuredLines = settings.lines;
  const configuredLineIds = configuredLines ? new Set(configuredLines.map((line) => line.id)) : undefined;
  const configuredLinesById = new Map(configuredLines?.map((line) => [line.id, line]) ?? []);

  return lines
    .filter((line) => configuredLineIds === undefined || configuredLineIds.has(line.id))
    .map((line) => {
      const configuredLine = configuredLinesById.get(line.id);
      if (!settings.allowLocalOverride || configuredLine === undefined) {
        return line;
      }

      return {
        ...line,
        name: configuredLine.displayName ?? configuredLine.name,
        operator: configuredLine.operator ?? line.operator,
      };
    })
    .sort((left, right) => {
      const statusDelta = statusOrder[left.status] - statusOrder[right.status];
      if (statusDelta !== 0) {
        return statusDelta;
      }
      const leftPriority = configuredLinesById.get(left.id)?.priority ?? Number.MAX_SAFE_INTEGER;
      const rightPriority = configuredLinesById.get(right.id)?.priority ?? Number.MAX_SAFE_INTEGER;
      return leftPriority - rightPriority || left.name.localeCompare(right.name, "ja-JP");
    });
}

function isTrafficData(value: unknown): value is TrafficData {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const payload = value as Partial<TrafficData>;
  return optionalIsoDateTimeString(payload.generatedAt) && isIsoDateTimeString(payload.updatedAt) && Array.isArray(payload.lines) && payload.lines.every(isTrafficLineData);
}

function isTrafficLineData(value: unknown): value is TrafficLineData {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const line = value as Partial<Record<keyof TrafficLineData, unknown>>;
  return (
    typeof line.id === "string" &&
    typeof line.name === "string" &&
    optionalString(line.operator) &&
    isTrafficStatus(line.status) &&
    isIsoDateTimeString(line.updatedAt) &&
    (line.delayMinutes === undefined || typeof line.delayMinutes === "number") &&
    optionalString(line.statusText) &&
    optionalString(line.detail) &&
    optionalString(line.reason) &&
    optionalString(line.recoveryEstimate) &&
    optionalString(line.alternateTransport)
  );
}

function isTrafficStatus(value: unknown): value is TrafficLineData["status"] {
  return value === "normal" || value === "delayed" || value === "partiallyDelayed" || value === "suspended" || value === "unknown";
}

async function fetchStaticJsonTraffic(settings: TrafficSettings) {
  const payload = await fetchStaticJson({
    cacheBusterIntervalSec: settings.cacheBusterIntervalSec,
    failureMessagePrefix: "Failed to fetch traffic JSON",
    invalidMessage: "Invalid traffic JSON",
    url: settings.url,
    validate: isTrafficData,
  });

  const lines = prepareTrafficLines(payload.lines, settings);

  return {
    generatedAt: payload.generatedAt,
    lines: lines.slice(0, settings.maxItems),
    updatedAt: payload.updatedAt,
  };
}

export function createTrafficService(): WidgetService<TrafficSettings, TrafficData> {
  return {
    fetch: fetchStaticJsonTraffic,
  };
}
