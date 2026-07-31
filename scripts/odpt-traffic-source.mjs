// ODPT (Open Data Platform for Transportation) traffic source.
//
// The three required lines are split across two separate ODPT programs with separate API hosts and
// separate consumerKeys (see documents/ImplementationPlan_Addendum.md §17):
// - 都営三田線 is Center data (permanent, CC BY) on api.odpt.org.
// - 東急目黒線 and JR山手線 are Challenge2026-limited data on api-challenge.odpt.org.
//
// ODPT has no shared status enum across operators: odpt:trainInformationText is free Japanese (and
// sometimes English) text whose "normal operation" wording differs per operator. normalTextPatterns
// below were captured from live responses on 2026-07-31; the delayed/suspended keyword matches in
// classifyStatus are an unverified hypothesis (no real incident was observed during implementation) and
// should be revisited against real delay text once one is seen.
const LINE_SOURCES = [
  {
    apiBase: "https://api.odpt.org/api/v4",
    consumerKeyEnv: "ODPT_CENTER_CONSUMER_KEY",
    id: "toei-mita",
    name: "都営三田線",
    normalTextPatterns: [/遅延はありません/],
    operator: "都営地下鉄",
    railway: "odpt.Railway:Toei.Mita",
  },
  {
    apiBase: "https://api-challenge.odpt.org/api/v4",
    consumerKeyEnv: "ODPT_CHALLENGE_CONSUMER_KEY",
    id: "tokyu-meguro",
    name: "東急目黒線",
    normalTextPatterns: [/平常通り運転/],
    operator: "東急電鉄",
    railway: "odpt.Railway:Tokyu.Meguro",
  },
  {
    apiBase: "https://api-challenge.odpt.org/api/v4",
    consumerKeyEnv: "ODPT_CHALLENGE_CONSUMER_KEY",
    id: "jr-east-yamanote",
    name: "山手線",
    normalTextPatterns: [/^平常運転$/, /^Service on schedule$/i],
    operator: "JR東日本",
    railway: "odpt.Railway:JR-East.Yamanote",
  },
];

export async function fetchOdptTrafficSource(env = process.env, options = {}) {
  const { fetchImpl = fetch, timeoutMs = 15000 } = options;
  const lines = await Promise.all(LINE_SOURCES.map((lineSource) => fetchLine(lineSource, env, { fetchImpl, timeoutMs })));

  return {
    lines,
    updatedAt: new Date().toISOString(),
  };
}

async function fetchLine(lineSource, env, { fetchImpl, timeoutMs }) {
  const fallbackUpdatedAt = new Date().toISOString();
  const consumerKey = env[lineSource.consumerKeyEnv];
  if (!consumerKey) {
    return unknownLine(lineSource, fallbackUpdatedAt, `${lineSource.consumerKeyEnv} is not set`);
  }

  try {
    const body = await requestTrainInformation({
      apiBase: lineSource.apiBase,
      consumerKey,
      fetchImpl,
      railway: lineSource.railway,
      timeoutMs,
    });

    if (!Array.isArray(body) || body.length === 0) {
      return unknownLine(lineSource, fallbackUpdatedAt, "ODPT returned no TrainInformation record");
    }

    const text = extractText(body[0]["odpt:trainInformationText"]);
    if (text === undefined) {
      return unknownLine(lineSource, fallbackUpdatedAt, "ODPT record had no trainInformationText");
    }

    return {
      id: lineSource.id,
      name: lineSource.name,
      operator: lineSource.operator,
      status: classifyStatus(text, lineSource.normalTextPatterns),
      statusText: text,
      updatedAt: toIsoStringOrNow(body[0]["dc:date"]),
    };
  } catch (error) {
    // Never log the request URL here: it carries acl:consumerKey as a query parameter, and that must
    // not end up in logs (see AGENTS.md "Static Hosting And Privacy").
    console.warn(`[odpt-traffic] ${lineSource.id} fetch failed: ${error instanceof Error ? error.message : String(error)}`);
    return unknownLine(lineSource, fallbackUpdatedAt, "ODPT fetch failed");
  }
}

async function requestTrainInformation({ apiBase, consumerKey, fetchImpl, railway, timeoutMs }) {
  const url = new URL(`${apiBase}/odpt:TrainInformation`);
  url.searchParams.set("odpt:railway", railway);
  url.searchParams.set("acl:consumerKey", consumerKey);

  const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}

function unknownLine(lineSource, updatedAt, detail) {
  return {
    detail,
    id: lineSource.id,
    name: lineSource.name,
    operator: lineSource.operator,
    status: "unknown",
    statusText: "取得失敗",
    updatedAt,
  };
}

function extractText(value) {
  if (typeof value === "string") {
    return value;
  }

  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (typeof value.ja === "string") {
      return value.ja;
    }
    if (typeof value.en === "string") {
      return value.en;
    }
  }

  return undefined;
}

function classifyStatus(text, normalTextPatterns) {
  if (normalTextPatterns.some((pattern) => pattern.test(text))) {
    return "normal";
  }

  if (/見合わせ|運休/.test(text)) {
    return "suspended";
  }

  if (/一部/.test(text) && /(遅延|運休|見合わせ)/.test(text)) {
    return "partiallyDelayed";
  }

  if (/遅延/.test(text)) {
    return "delayed";
  }

  return "unknown";
}

function toIsoStringOrNow(value) {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }

  return new Date().toISOString();
}
