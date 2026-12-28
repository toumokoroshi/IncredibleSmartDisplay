import type { TrafficData, TrafficLineData, TrafficSettings } from "./types";

export type TrafficTone = "normal" | "delayed" | "suspended" | "unknown";

export type TrafficDisplayLine = {
  id: string;
  name: string;
  status: string;
  // What the operator says about the line, in its own words.
  text: string;
  tone: TrafficTone;
  updatedAt?: string;
};

// The lines never move, at home or in detail: they follow the configured order, not the impact order of the data, and a line the
// data does not mention stays in place as unconfirmed.
export function getDisplayLines(settings: TrafficSettings | undefined, data: TrafficData | undefined): TrafficDisplayLine[] {
  const configuredLines = settings?.lines ?? [];
  const dataLines = data?.lines ?? [];

  if (configuredLines.length === 0) {
    return dataLines.map((line) => ({ id: line.id, name: line.name, ...getReport(line) }));
  }

  return [...configuredLines]
    .sort((left, right) => (left.priority ?? Number.MAX_SAFE_INTEGER) - (right.priority ?? Number.MAX_SAFE_INTEGER))
    .map((configured) => ({
      id: configured.id,
      name: configured.displayName ?? configured.name,
      ...getReport(dataLines.find((line) => line.id === configured.id)),
    }));
}

function getReport(line: TrafficLineData | undefined): Omit<TrafficDisplayLine, "id" | "name"> {
  return { ...getDisplayStatus(line), text: getReportText(line), updatedAt: line?.updatedAt };
}

function getReportText(line: TrafficLineData | undefined) {
  // On an unknown line, detail holds the technical reason why nothing could be fetched.
  if (line === undefined || (line.status === "unknown" && line.detail !== undefined)) {
    return "運行情報を取得できません。";
  }

  return line.statusText ?? [line.detail, line.reason].filter(Boolean).join("、");
}

function getDisplayStatus(line: TrafficLineData | undefined): Pick<TrafficDisplayLine, "status" | "tone"> {
  switch (line?.status) {
    case "normal":
      return { status: "平常", tone: "normal" };
    case "delayed":
      return { status: line.delayMinutes === undefined ? "遅延" : `${line.delayMinutes}分遅れ`, tone: "delayed" };
    case "partiallyDelayed":
      return { status: "一部遅延", tone: "delayed" };
    case "suspended":
      return { status: "見合わせ", tone: "suspended" };
    default:
      return { status: "未確認", tone: "unknown" };
  }
}

// Station numbering letters and line colors printed on the operators' own signs.
const lineMarks: Record<string, { color: string; letters: string }> = {
  "toei-mita": { color: "#0079c2", letters: "I" },
  "tokyu-meguro": { color: "#009cd2", letters: "MG" },
  "jr-east-yamanote": { color: "#80c241", letters: "JY" },
};

export function getLineMark(line: Pick<TrafficDisplayLine, "id" | "name">) {
  return lineMarks[line.id] ?? { color: "var(--neutral-bar)", letters: line.name.slice(0, 1) };
}
