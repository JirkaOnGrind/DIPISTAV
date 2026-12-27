import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const localEnvPath = resolve(projectRoot, ".env.local");
const functionEnvPath = resolve(projectRoot, "supabase", "functions", ".env");

const source = await readFile(localEnvPath, "utf8");
const values = new Map();
for (const rawLine of source.split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) continue;
  const separator = line.indexOf("=");
  if (separator < 1) continue;
  values.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
}

const mapyApiKey = values.get("MAPY_API_KEY");
if (!mapyApiKey) {
  throw new Error("MAPY_API_KEY is missing from .env.local");
}
if (/\r|\n/.test(mapyApiKey)) {
  throw new Error("MAPY_API_KEY contains an invalid line break");
}

await mkdir(dirname(functionEnvPath), { recursive: true });
// Preserve mail webhook settings and any other existing function secrets.
const current = await readFile(functionEnvPath, "utf8").catch(() => "");
const preserved = current
  .split(/\r?\n/)
  .filter((line) => line && !line.startsWith("MAPY_API_KEY="));
await writeFile(
  functionEnvPath,
  `${preserved.join("\n")}${preserved.length ? "\n" : ""}MAPY_API_KEY=${mapyApiKey}\n`,
  { encoding: "utf8", mode: 0o600 },
);
console.log("Prepared the ignored Supabase Edge Function secret file.");
