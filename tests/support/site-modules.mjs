// Lets logic tests import the site's own TypeScript files: finds "@/…",
// imports written without a file ending, and JSON, the way Next does.

import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "../..");

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    const base = specifier.startsWith("@/")
      ? path.join(ROOT, specifier.slice(2))
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:")
        ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
        : null;
    if (base && fs.statSync(base, { throwIfNoEntry: false })?.isFile()) return { url: pathToFileURL(base).href, shortCircuit: true };
    if (base) {
      const hit = [".ts", ".tsx", "/index.ts"].map((end) => base + end).find((f) => fs.existsSync(f));
      if (hit) return { url: pathToFileURL(hit).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.endsWith(".json")) return next(url, context);
    return { format: "module", source: `export default ${fs.readFileSync(fileURLToPath(url), "utf8")}`, shortCircuit: true };
  },
});
