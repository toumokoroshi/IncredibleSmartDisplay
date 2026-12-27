import type { TrafficData, TrafficLineData, TrafficSettings } from "./types";

export type TrafficTone = "normal" | "delayed" | "suspended" | "unknown";

export type TrafficHomeLine = {
  id: string;
  name: string;
  status: string;
  tone: TrafficTone;
};

// The home tiles never move: they follow the configured order, not the impact order of the data, and a line the
// data does not mention stays in place as unconfirmed.
export function getHomeLines(settings: TrafficSettings | undefined, data: TrafficData | undefined): TrafficHomeLine[] {
  const configuredLines = settings?.lines ?? [];
  const dataLines = data?.lines ?? [];

  if (configuredLines.length === 0) {
    return dataLines.map((line) => ({ id: line.id, name: line.name, ...getHomeStatus(line) }));
  }

  return [...configuredLines]
    .sort((left, right) => (left.priority ?? Number.MAX_SAFE_INTEGER) - (right.priority ?? Number.MAX_SAFE_INTEGER))
    .map((configured) => ({
      id: configured.id,
      name: configured.displayName ?? configured.name,
      ...getHomeStatus(dataLines.find((line) => line.id === configured.id)),
    }));
}

function getHomeStatus(line: TrafficLineData | undefined): Pick<TrafficHomeLine, "status" | "tone"> {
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

export function getLineMark(line: Pick<TrafficHomeLine, "id" | "name">) {
  return lineMarks[line.id] ?? { color: "var(--neutral-bar)", letters: line.name.slice(0, 1) };
}

export function getStatusLabel(line: TrafficLineData) {
  if (line.status === "delayed" && typeof line.delayMinutes === "number") {
    return `+${line.delayMinutes}`;
  }

  if (line.status === "partiallyDelayed") {
    return "一部";
  }

  if (line.status === "suspended") {
    return "停止";
  }

  if (line.status === "normal") {
    return "OK";
  }

  return "確認";
}

export function getStatusClass(line: TrafficLineData) {
  switch (line.status) {
    case "normal":
      return "bg-ok-soft text-ok";
    case "delayed":
    case "partiallyDelayed":
      return "bg-warn-soft text-warn";
    case "suspended":
      return "bg-alert-soft text-alert";
    default:
      return "bg-neutral-soft text-neutral";
  }
}

export function getCounts(lines: TrafficLineData[]) {
  const delayed = lines.filter((line) => line.status === "delayed" || line.status === "partiallyDelayed").length;
  const suspended = lines.filter((line) => line.status === "suspended").length;
  const unknown = lines.filter((line) => line.status === "unknown").length;
  const affected = lines.filter((line) => line.status !== "normal").length;
  const normal = lines.length - affected;
  return { affected, delayed, normal, suspended, total: lines.length, unknown };
}

export function getDetailStatusLabel(line: TrafficLineData) {
  if (line.status === "delayed" && typeof line.delayMinutes === "number") {
    return `遅延 +${line.delayMinutes}分`;
  }
  if (line.status === "partiallyDelayed") {
    return "一部遅延";
  }
  if (line.status === "suspended") {
    return "運転見合わせ";
  }
  if (line.status === "normal") {
    return "通常";
  }
  return "要確認";
}

export function getTrafficSeverity(counts: ReturnType<typeof getCounts>) {
  if (counts.suspended > 0) {
    return "suspended";
  }

  if (counts.delayed > 0) {
    return "delayed";
  }

  if (counts.unknown > 0) {
    return "unknown";
  }

  return "normal";
}

export function getDetailHeadline(counts: ReturnType<typeof getCounts>) {
  const severity = getTrafficSeverity(counts);

  if (severity === "suspended") {
    return `${counts.suspended}路線で運転見合わせ`;
  }

  if (severity === "delayed") {
    return `${counts.affected}路線に影響。見合わせなし`;
  }

  if (severity === "unknown") {
    return `${counts.unknown}路線が未確認。前回情報を表示`;
  }

  return "登録路線はすべて通常運行";
}

export function getActionSummary(counts: ReturnType<typeof getCounts>) {
  const severity = getTrafficSeverity(counts);

  if (severity === "suspended") {
    return "経路変更を確認してください。";
  }

  if (severity === "delayed") {
    return "出発時刻に余裕を持ってください。";
  }

  if (severity === "unknown") {
    return "データ鮮度に注意してください。";
  }

  return "通常どおり移動できます。";
}

export function getSeverityClasses(severity: ReturnType<typeof getTrafficSeverity>) {
  if (severity === "suspended") {
    return {
      action: "border-alert-bar/20 text-ink before:w-[13px] before:bg-alert-bar",
      headline: "text-alert",
      metric: "text-alert",
    };
  }

  if (severity === "delayed") {
    return {
      action: "border-warn-bar/20 text-ink before:w-[9px] before:bg-warn-bar",
      headline: "text-warn",
      metric: "text-warn",
    };
  }

  if (severity === "unknown") {
    return {
      action: "border-neutral-bar/30 text-ink before:w-[9px] before:bg-neutral-bar",
      headline: "text-neutral",
      metric: "text-neutral",
    };
  }

  return {
    action: "border-ok-bar/20 text-ink before:w-[5px] before:bg-ok-bar",
    headline: "text-ok",
    metric: "text-ok",
  };
}

export function getLineTextClass(line: TrafficLineData) {
  if (line.status === "normal") {
    return "text-ok";
  }

  if (line.status === "suspended") {
    return "text-alert";
  }

  if (line.status === "unknown") {
    return "text-neutral";
  }

  return "text-warn";
}
