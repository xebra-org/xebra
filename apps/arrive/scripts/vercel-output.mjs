// Lays the build out the way Vercel serves it: the static page, and the API as one function.
// https://vercel.com/docs/build-output-api
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const out = new URL("../.vercel/output/", import.meta.url);
const fn = new URL("functions/api.func/", out);
const put = (name, value, base = out) =>
  writeFileSync(new URL(name, base), JSON.stringify(value, null, 2));

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync(new URL("../dist/", import.meta.url), new URL("static/", out), { recursive: true });
cpSync(new URL("../dist-api/", import.meta.url), fn, { recursive: true });
put("package.json", { type: "module" }, fn);
put(
  ".vc-config.json",
  { runtime: "nodejs22.x", handler: "node.js", launcherType: "Nodejs", maxDuration: 60 },
  fn,
);
put("config.json", {
  version: 3,
  routes: [
    { src: "/(v1/.*|mcp)", dest: "/api?__path=/$1" },
    {
      src: "/assets/.*",
      headers: { "cache-control": "public, max-age=31536000, immutable" },
      continue: true,
    },
    { src: "/batch/?", dest: "/index.html" },
    { handle: "filesystem" },
  ],
});
