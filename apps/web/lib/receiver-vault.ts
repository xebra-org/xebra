import type { Family } from "./wallets/types";

/**
 * How saved receivers are locked to a wallet.
 *
 * The wallet signs one fixed text. From that signature the browser derives two unrelated values: an
 * id, which finds the list on our server, and a key, which encrypts it and never leaves the device.
 * The same wallet gives the same signature anywhere, so another device finds and opens the same list.
 *
 * So our database cannot say who anyone pays, and, because AES-GCM refuses a changed list, nobody
 * who reaches the database can swap an address in one. The cost is that we cannot recover a list
 * for someone who lost the wallet.
 *
 * This relies on signatures that come out the same every time. Ed25519 always does and Ethereum keys
 * do in practice (RFC 6979); smart-contract and passkey wallets do not, and `wallets/sign-proof.ts`
 * refuses them.
 */

/** Changing any of these strings orphans every saved list. */
const SCHEME = "xebra.saved-receivers.v1";

export interface VaultKeys {
  family: Family;
  address: string;
  /** 32 bytes, hex: the bearer token of `/api/saved-receivers`. */
  id: string;
  /** 32 bytes, hex: the AES-256-GCM key. Stays on the device. */
  key: string;
}

const utf8 = (s: string) => new TextEncoder().encode(s);
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => Number.parseInt(x, 16));

const toBase64 = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
};
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveVault(
  family: Family,
  address: string,
  signature: Uint8Array,
): Promise<VaultKeys> {
  const material = await crypto.subtle.importKey(
    "raw",
    signature as Uint8Array<ArrayBuffer>,
    "HKDF",
    false,
    ["deriveBits"],
  );
  const owner = family === "evm" || family === "sui" ? address.toLowerCase() : address;
  const bits = async (use: string) =>
    toHex(
      new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "HKDF",
            hash: "SHA-256",
            salt: utf8(SCHEME),
            info: utf8(`${family}:${owner}:${use}`),
          },
          material,
          256,
        ),
      ),
    );
  return { family, address, id: await bits("id"), key: await bits("key") };
}

const importKey = (key: string) =>
  crypto.subtle.importKey("raw", fromHex(key), "AES-GCM", false, ["encrypt", "decrypt"]);

/** Base64 of a fresh 12-byte nonce followed by the ciphertext. */
export async function seal(key: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8(SCHEME) },
    await importKey(key),
    utf8(text),
  );
  const out = new Uint8Array(12 + sealed.byteLength);
  out.set(iv);
  out.set(new Uint8Array(sealed), 12);
  return toBase64(out);
}

/** Throws when the list was not sealed with this key or was changed since. */
export async function unseal(key: string, blob: string): Promise<string> {
  const bytes = fromBase64(blob);
  const text = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: utf8(SCHEME) },
    await importKey(key),
    bytes.slice(12),
  );
  return new TextDecoder().decode(text);
}
