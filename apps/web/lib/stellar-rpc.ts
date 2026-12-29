import { rpc } from "@stellar/stellar-sdk";

/**
 * The Stellar RPC client the app uses, with other public servers behind the configured one.
 *
 * The browser talks to Stellar RPC directly, so one unreachable server used to stop every transfer
 * out of Stellar. It does not have to be down for that: on 2026-12-29 `mainnet.sorobanrpc.com` was
 * healthy everywhere except on networks whose DNS returned two addresses that did not answer there.
 *
 * Reads move on to the next server when one does not answer. A signed transaction is never sent a
 * second time from here: a send that got no answer may still have gone out, and a second server
 * could then refuse the copy (`txBadSeq`) and make a transfer that landed look like one that failed.
 * `submitSigned` looks that case up by hash instead. The send goes once, to a server that has
 * answered a read in the last minute; when none has, a health check finds one first.
 */

/** Public mainnet servers that accept calls from a browser. This app is mainnet-only (`env.ts`). */
export const BACKUP_RPC_URLS: readonly string[] = [
  "https://rpc.lightsail.network",
  "https://soroban-rpc.mainnet.stellar.gateway.fm",
];

/** How long one server gets to answer a read before the next is asked. */
export const READ_TIMEOUT_MS = 6_000;
/** A send is not repeated, so it gets longer. */
export const SEND_TIMEOUT_MS = 20_000;
/** How long a backup stays first after it answered for the configured server. */
export const PREFER_BACKUP_MS = 5 * 60_000;

// Per configured URL: the server that last answered in its place. Shared by every client on the
// page, so only the first read after an outage waits for the timeout.
const preferred = new Map<string, { url: string; until: number }>();

/** When a server last answered for each configured URL. */
const answeredAt = new Map<string, number>();
const RECENT_MS = 60_000;

const key = (url: string) => url.replace(/\/+$/, "");

/** The servers to ask, in order. */
export function rpcOrder(primary: string, now = Date.now()): string[] {
  const all = [primary, ...BACKUP_RPC_URLS.filter((u) => key(u) !== key(primary))];
  const pick = preferred.get(key(primary));
  if (!pick || pick.until <= now) return all;
  return [pick.url, ...all.filter((u) => u !== pick.url)];
}

/** For tests. */
export const forgetPreferredRpc = () => {
  preferred.clear();
  answeredAt.clear();
};

export function stellarRpc(primary: string): rpc.Server {
  const server = new rpc.Server(primary);
  const client = server.httpClient;
  const post = client.post.bind(client);

  const read = async (body: unknown, config?: Record<string, unknown>) => {
    const order = rpcOrder(primary);
    let failure: unknown;
    for (const url of order) {
      try {
        // An RPC-level error (a refused simulation, say) is an answer and arrives as a normal
        // response. Only no answer, or an HTTP error such as 429 or 503, throws here.
        const response = await post(url, body, { ...config, timeout: READ_TIMEOUT_MS });
        if (url === primary) preferred.delete(key(primary));
        else if (url !== order[0]) {
          preferred.set(key(primary), { url, until: Date.now() + PREFER_BACKUP_MS });
        }
        answeredAt.set(key(primary), Date.now());
        return response;
      } catch (err) {
        failure = err;
      }
    }
    throw failure;
  };

  // Every RPC method of the SDK's `Server` goes through this one call.
  client.post = (async (_url: string, body: unknown, config?: Record<string, unknown>) => {
    if ((body as { method?: unknown } | null)?.method !== "sendTransaction") {
      return read(body, config);
    }
    if (Date.now() - (answeredAt.get(key(primary)) ?? 0) > RECENT_MS) {
      await read({ jsonrpc: "2.0", id: 1, method: "getHealth" }).catch(() => undefined);
    }
    const [url = primary] = rpcOrder(primary);
    return post(url, body, { ...config, timeout: SEND_TIMEOUT_MS });
  }) as typeof client.post;

  return server;
}
