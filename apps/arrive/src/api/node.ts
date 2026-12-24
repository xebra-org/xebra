/** Serves the API from Node: in `vite dev`, in `vite preview` and as the hosted function. */
import type { IncomingMessage, ServerResponse } from "node:http";
import { MAX_BODY_BYTES } from "../../../web/lib/mcp/protocol.js";
import handle from "./index.js";

const one = (header: string | string[] | undefined) =>
  (Array.isArray(header) ? header[0] : header)?.split(",")[0]?.trim();

export default async function serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Stop storing past the limit; the handler refuses anything this long.
    if (size <= MAX_BODY_BYTES * 2) chunks.push(chunk);
  }
  const proto = one(req.headers["x-forwarded-proto"]) ?? "http";
  const host = one(req.headers["x-forwarded-host"]) ?? req.headers.host ?? "localhost";
  const url = new URL(req.url ?? "/", `${proto}://${host}`);
  // The hosted route table passes the address asked for here (scripts/vercel-output.mjs).
  const asked = url.searchParams.get("__path");
  if (asked) url.pathname = asked;

  const body = req.method === "POST" ? { body: Buffer.concat(chunks) } : {};
  const answer = await handle(new Request(url, { method: req.method ?? "GET", ...body }));
  res.statusCode = answer.status;
  answer.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await answer.arrayBuffer()));
}
