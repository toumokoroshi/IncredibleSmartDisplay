import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeTrafficJson } from "./generate-traffic-json.mjs";
import { fetchOdptTrafficSource } from "./odpt-traffic-source.mjs";

if (isDirectRun()) {
  await generateOdptTrafficJsonFromEnv();
}

export async function generateOdptTrafficJsonFromEnv(env = process.env) {
  const source = await fetchOdptTrafficSource(env);
  return writeTrafficJson({
    generatedAtDate: new Date(),
    outputPath: resolve(process.cwd(), env.TRAFFIC_OUTPUT_PATH ?? "public/data/traffic.json"),
    source,
  });
}

function isDirectRun() {
  return process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
}
