/** Lets Node run the app's TypeScript: resolves `@/` and extensionless imports. */
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = new URL("..", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    let url = null;
    if (specifier.startsWith("@/")) url = new URL(specifier.slice(2), ROOT);
    else if (specifier.startsWith(".") && context.parentURL) url = new URL(specifier, context.parentURL);
    if (url) {
      for (const candidate of [url.href, `${url.href}.ts`, `${url.href}.tsx`]) {
        const path = fileURLToPath(candidate);
        if (existsSync(path) && /\.\w+$/.test(path)) return next(pathToFileURL(path).href, context);
      }
    }
    return next(specifier, context);
  },
});
