// The portal's MSAL cache (msal-browser 5). Since late November 2026 the portal
// keeps it in localStorage, each entry encrypted: `{id, nonce, data}` with
// AES-GCM under a key derived (HKDF, SHA-256) from the session cookie
// `msal.cache.encryption` = `{id, key}`. Older builds kept plain JSON in
// sessionStorage. Pure: storage contents and the cookie string go in.

/** Which storage entries belong to the portal's MSAL cache. */
export function isMsalKey(key: string): boolean {
  return key.startsWith("msal") || /refreshtoken|accesstoken|idtoken/i.test(key);
}

export const MSAL_COOKIE = "msal.cache.encryption";
/** The portal's B2C application id; MSAL binds each entry's key to it. */
export const MSAL_CLIENT_ID = "1d13e529-99b8-48fe-a77d-844853ae25bf";

function b64url(s: string): Uint8Array<ArrayBuffer> {
  let t = s.replace(/-/g, "+").replace(/_/g, "/");
  while (t.length % 4) t += "=";
  const bin = atob(t);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The `{id, key}` MSAL keeps in its session cookie, from `document.cookie`. */
export function msalCookie(cookies: string): { id: string; key: string } | null {
  const raw = cookies.split(/;\s*/).find((c) => c.startsWith(`${MSAL_COOKIE}=`));
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw.slice(MSAL_COOKIE.length + 1))) as { id?: unknown; key?: unknown };
    return typeof v.id === "string" && typeof v.key === "string" ? { id: v.id, key: v.key } : null;
  } catch {
    return null;
  }
}

function sealed(value: string): { id: string; nonce: string; data: string } | null {
  try {
    const p = JSON.parse(value) as { id?: unknown; nonce?: unknown; data?: unknown } | null;
    return p && typeof p.id === "string" && typeof p.nonce === "string" && typeof p.data === "string" ? { id: p.id, nonce: p.nonce, data: p.data } : null;
  } catch {
    return null; // not JSON: a plain value
  }
}

/**
 * The readable MSAL entries of one storage area, as `key → JSON text`.
 * Plain entries pass through. Encrypted ones are decrypted with the cookie's
 * key; entries from an earlier browser session (another key id), or ones that
 * fail to decrypt, are left out: MSAL treats them as expired too.
 */
export async function readMsalCache(items: Record<string, string>, cookies: string, clientId = MSAL_CLIENT_ID): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const cookie = msalCookie(cookies);
  let base: CryptoKey | null = null;
  for (const [k, v] of Object.entries(items)) {
    if (!isMsalKey(k)) continue;
    const p = sealed(v);
    if (!p) {
      out[k] = v;
      continue;
    }
    if (!cookie || p.id !== cookie.id) continue;
    try {
      base ??= await crypto.subtle.importKey("raw", b64url(cookie.key), "HKDF", false, ["deriveKey"]);
      const info = new TextEncoder().encode(k.includes(clientId) ? clientId : "");
      const key = await crypto.subtle.deriveKey({ name: "HKDF", salt: b64url(p.nonce), hash: "SHA-256", info }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(12) }, key, b64url(p.data));
      out[k] = new TextDecoder().decode(plain);
    } catch {
      // wrong key or damaged entry
    }
  }
  return out;
}
