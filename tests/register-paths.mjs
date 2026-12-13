import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      const target = path.resolve(rootDir, rel);
      const candidates = [target, `${target}.ts`, `${target}.tsx`, path.join(target, "index.ts")];
      for (const c of candidates) {
        try {
          return nextResolve(pathToFileURL(c).href, context);
        } catch {
          // try next candidate
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
