#!/usr/bin/env node
// Serves the Veil Connect testnet check at http://localhost:3000, the one origin Veil's
// `xebra-test` app id answers (Miracle656/veil frontend/wallet/lib/connect.ts).
//
//   node scripts/veil-connect-testnet/serve.mjs
//   open http://localhost:3000/?to=0x<your Arc testnet address>&amount=5
//
// Connect, then Send: Veil's window asks you to unlock (passkey), then shows the bridge() call,
// the USDC leaving your wallet address (C…) and the capped allowance to Circle's TokenMessenger;
// approve with your passkey. The wallet must be on Testnet in Veil, already deployed, and hold
// testnet USDC on its C… address. Add &from=<the wallet's spending address, G…> to spend that
// account's USDC instead (it needs XLM and a USDC trustline). Stellar TESTNET only: nothing here
// can touch mainnet, and Veil refuses `xebra-test` calls on mainnet.
//
// The page runs the site's own Veil code (apps/web/lib/wallets/veil.ts, apps/web/lib/veil-bridge.ts)
// bundled with esbuild. Stop with Ctrl-C; port 3000 must be free (stop `pnpm dev` first).
import { readFileSync, realpathSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");
// esbuild comes with tsup (packages/sdk's bundler); pnpm keeps it beside tsup's real path.
const require = createRequire(
  realpathSync(join(ROOT, "packages/sdk/node_modules/tsup/package.json")),
);
const esbuild = require("esbuild");

const built = await esbuild.build({
  entryPoints: [join(HERE, "page.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
  target: "es2022",
  nodePaths: [join(ROOT, "apps/web/node_modules")],
  define: { global: "globalThis" },
  logLevel: "warning",
});
const js = built.outputFiles[0].text;
const html = readFileSync(join(HERE, "index.html"), "utf8");

createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost:3000").pathname;
  if (path === "/page.js") {
    res.writeHead(200, { "content-type": "text/javascript" });
    res.end(js);
    return;
  }
  if (path === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  res.writeHead(404).end();
}).listen(3000, "localhost", () => {
  console.log(`Veil Connect testnet check on http://localhost:3000 (bundle ${js.length} bytes)`);
});
