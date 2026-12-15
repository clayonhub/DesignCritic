import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const id = "73d7f5d3-a452-42f5-9d69-57ea7c8e9ca9";
const result = spawnSync("npx", ["-y", "upstash@latest", "redis", "get", "--db-id", id], {
  shell: process.platform === "win32",
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
});
if (result.status !== 0) {
  console.error("Cannot read DesignCritic. Run npx upstash@latest login and verify account access.");
  process.exit(1);
}

try {
  const db = JSON.parse(result.stdout);
  if (db.database_id !== id || db.database_name !== "DesignCritic" ||
      !/^[a-z0-9.-]+\.upstash\.io$/i.test(db.endpoint) ||
      !db.rest_token || !db.password || !/^\d+$/.test(db.port)) throw new Error();
  const values = {
    UPSTASH_REDIS_REST_URL: "https://" + db.endpoint,
    UPSTASH_REDIS_REST_TOKEN: db.rest_token,
    REDIS_URL: "rediss://default:" + encodeURIComponent(db.password) + "@" + db.endpoint + ":" + db.port,
  };
  const path = new URL("../.env", import.meta.url);
  const lines = readFileSync(path, "utf8").trimEnd().split(/\r?\n/)
    .filter(line => !Object.hasOwn(values, line.split("=")[0].trim()));
  for (const [key, value] of Object.entries(values)) {
    if (/[\r\n#\s]/.test(value)) throw new Error();
    lines.push(key + "=" + value);
  }
  writeFileSync(path, lines.join("\n") + "\n", { mode: 0o600 });
  console.log("Saved DesignCritic REST and TLS connection settings.");
} catch {
  console.error("Could not verify the DesignCritic response or save .env.");
  process.exitCode = 1;
}
