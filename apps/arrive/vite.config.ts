import type { IncomingMessage, ServerResponse } from "node:http";
import { type Plugin, defineConfig } from "vite";

type Serve = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

/** The API at `/v1/...` and `/mcp`, on the same port as the page. */
function api(): Plugin {
  const route =
    (load: () => Promise<{ default: Serve }>) =>
    (req: IncomingMessage, res: ServerResponse, next: (e?: unknown) => void) => {
      if (!/^\/(arrive\/)?(v1\/|mcp(\?|$))/.test(req.url ?? "")) return next();
      load()
        .then((m) => m.default(req, res))
        .catch(next);
    };
  return {
    name: "arrive-api",
    configureServer(server) {
      server.middlewares.use(
        route(() => server.ssrLoadModule("/src/api/node.ts") as Promise<{ default: Serve }>),
      );
    },
    configurePreviewServer(server) {
      const built = new URL("./dist-api/node.js", import.meta.url).href;
      server.middlewares.use(route(() => import(/* @vite-ignore */ built)));
    },
  };
}

export default defineConfig(({ command, isPreview, isSsrBuild }) => ({
  plugins: [api()],
  // Hosted, the page is xebra.exchange/arrive, so its files need that address too.
  base: command === "build" || isPreview ? "/arrive/" : "/",
  // The fonts and logos are the web app's own files, one folder up.
  server: { fs: { allow: ["../.."] } },
  build: {
    target: "es2022",
    // The networks' code is one large file, loaded on the first click.
    chunkSizeWarningLimit: 2000,
    ...(isSsrBuild ? { copyPublicDir: false } : {}),
  },
  // The hosted function has no node_modules beside it, so everything goes in the file.
  ...(isSsrBuild ? { ssr: { noExternal: true as const } } : {}),
  esbuild: { jsx: "automatic" },
}));
