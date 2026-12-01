const { registerHooks } = require("node:module");
const { existsSync } = require("node:fs");
const { fileURLToPath } = require("node:url");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.includes("/src/lib/") && /^\.{1,2}\//.test(specifier)) {
      const source = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(source))) {
        return { ...nextResolve(source.href, context), format: "module-typescript" };
      }
    }

    const resolved = nextResolve(specifier, context);
    if (resolved.url.startsWith("file:") && /\/src\/lib\/[^/]+\.ts$/.test(resolved.url)) {
      return { ...resolved, format: "module-typescript" };
    }
    return resolved;
  },
});

require("./domain.js").load();
require("./domain-rounds.js").load();
require("./domain-overview.js").load();
require("./storage.js").load();
require("./pwa.js").load();
