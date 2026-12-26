// Builds and runs the real site against the stand-in backend.

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ADMIN_EMAIL, ANON_KEY, SERVICE_KEY } from "./backend.mjs";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const OUTPUT = path.join(ROOT, "tests/output");
/** TEST_PORT=55990 npm test: when something else is using these. */
export const BACKEND_PORT = Number(process.env.TEST_PORT) || 54990;
export const SITE_PORT = BACKEND_PORT + 1;
export const BACKEND = `http://127.0.0.1:${BACKEND_PORT}`;
const NEXT = path.join(ROOT, "node_modules/next/dist/bin/next");

function environment(extra = {}) {
  const env = { ...process.env };
  // Next also reads local .env files. Blank out every name in them first, so
  // the real keys can't reach a test.
  for (const f of [".env", ".env.local", ".env.production", ".env.production.local"]) {
    const file = path.join(ROOT, f);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const name = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];
      if (name) env[name] = "";
    }
  }
  return {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: BACKEND,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    ADMIN_EMAIL,
    TEST_BUILD: "1", // its own output folder, see next.config.ts
    NEXT_TELEMETRY_DISABLED: "1",
    TZ: "UTC", // like Vercel
    ...extra,
  };
}

export function build() {
  return new Promise((ok, no) => {
    let log = "";
    const p = spawn(process.execPath, [NEXT, "build"], { cwd: ROOT, env: environment(), stdio: ["ignore", "pipe", "pipe"] });
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (log += d));
    p.on("exit", (code) => (code === 0 ? ok(log) : no(new Error(`the site doesn't build:\n${log.slice(-4000)}`))));
  });
}

export async function start(port) {
  fs.mkdirSync(OUTPUT, { recursive: true });
  const logFile = path.join(OUTPUT, `server-${port}.log`);
  const log = fs.openSync(logFile, "w");
  // An old one that still answers there would be tested instead of this one.
  if (await fetch(`http://127.0.0.1:${port}/robots.txt`).then(() => true, () => false)) throw new Error(`something else is running at port ${port} already`);
  const p = spawn(process.execPath, [NEXT, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: ROOT,
    env: environment({ NODE_OPTIONS: `--import=${path.join(import.meta.dirname, "outside.mjs")}` }),
    stdio: ["ignore", log, log],
  });
  // Whatever ends the tests ends the site, too.
  process.once("exit", () => p.kill());
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    if (p.exitCode !== null || i > 150) throw new Error(`the site didn't start:\n${fs.readFileSync(logFile, "utf8").slice(-2000)}`);
    try {
      await fetch(`${url}/robots.txt`);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  return { url, logFile, stop: () => new Promise((ok) => (p.once("exit", ok), p.kill())) };
}
