import { defineConfig } from "vite";

export default defineConfig({
  // The fonts and logos are the web app's own files, one folder up.
  server: { fs: { allow: ["../.."] } },
  build: { target: "es2022" },
  esbuild: { jsx: "automatic" },
});
