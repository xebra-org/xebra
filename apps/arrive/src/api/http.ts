/** The HTTP API and the MCP endpoint, as one function from a request to a response. */
import { MAX_BODY_BYTES, handleBody } from "../../../web/lib/mcp/protocol.js";
import { type Deposits, Problem, type ProblemCode, VAULTS } from "./deposits.js";
import { buildServer } from "./mcp.js";

const STATUS: Record<ProblemCode, number> = {
  bad_request: 400,
  not_found: 404,
  not_ready: 409,
  vault_refused: 409,
  unavailable: 503,
};

// Open to any site: there is no cookie, key or account here for another page to borrow.
const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers":
    "content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id",
  "cache-control": "no-store",
};
/**
 * The demo's address on the main site. Requests that come through it arrive under `/arrive` with the
 * demo's own host name, so the link a person opens cannot be read from the request.
 */
const ON_MAIN_SITE = "https://xebra.exchange/arrive";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });
const problem = (code: ProblemCode, message: string, status = STATUS[code]) =>
  json({ error: { code, message } }, status);

async function readBody(request: Request): Promise<string> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Problem("bad_request", "The request is too large.");
  return text;
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = JSON.parse(await readBody(request));
  } catch (e) {
    if (e instanceof Problem) throw e;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new Problem("bad_request", "Send a JSON object.");
  }
  return body as Record<string, unknown>;
}

export function createHandler(deposits: Deposits) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
    const { pathname: asked, origin } = new URL(request.url);
    const pathname = asked.replace(/^\/arrive(?=\/)/, "");
    const page = pathname === asked ? `${origin}/` : ON_MAIN_SITE;
    const route = `${request.method} ${pathname.replace(/\/$/, "")}`;
    try {
      switch (route) {
        case "POST /mcp": {
          const reply = await handleBody(await readBody(request), buildServer(deposits, page));
          return reply.json
            ? json(reply.json, reply.status)
            : new Response(null, { status: reply.status, headers: HEADERS });
        }
        case "GET /v1/vaults":
          return json({
            vaults: VAULTS.map(({ id, name, contract, note }) => ({ id, name, contract, note })),
          });
        case "POST /v1/deposits/quote":
          return json(await deposits.quote(await readJson(request)));
        case "POST /v1/deposits":
          return json(await deposits.create(await readJson(request), page), 201);
      }
      const one = pathname.match(/^\/v1\/deposits\/arc\/([^/]+)(\/finish)?\/?$/);
      if (one && request.method === "GET" && !one[2]) return json(await deposits.status(one[1]));
      if (one && request.method === "POST" && one[2]) return json(await deposits.finish(one[1]));
      return problem("not_found", "There is nothing at this address.");
    } catch (e) {
      if (e instanceof Problem) return problem(e.code, e.message);
      console.error(e);
      return problem("unavailable", "Something went wrong on our side. Try again.", 500);
    }
  };
}
