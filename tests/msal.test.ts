import { describe, expect, it } from "vitest";
import { MSAL_CLIENT_ID, msalCookie, readMsalCache } from "../src/shared/msal";

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Encrypts the way msal-browser 5 does (HKDF-SHA-256 → AES-GCM, zero IV). */
async function seal(rawKey: Uint8Array<ArrayBuffer>, id: string, storageKey: string, plain: string): Promise<string> {
  const nonce = crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey("raw", rawKey, "HKDF", false, ["deriveKey"]);
  const info = new TextEncoder().encode(storageKey.includes(MSAL_CLIENT_ID) ? MSAL_CLIENT_ID : "");
  const key = await crypto.subtle.deriveKey({ name: "HKDF", salt: nonce, hash: "SHA-256", info }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: new Uint8Array(12) }, key, new TextEncoder().encode(plain)));
  return JSON.stringify({ id, nonce: b64(nonce), data: b64(data), lastUpdatedAt: "1" });
}

const RT_KEY = `msal.3|uid.tid|msrcweb.b2clogin.com|refreshtoken|${MSAL_CLIENT_ID}||`;
const ACCOUNT_KEY = "msal.3|uid.tid|msrcweb.b2clogin.com|tid";
const rawKey = crypto.getRandomValues(new Uint8Array(32));
const cookies = (id: string, key = rawKey) => `other=1; msal.cache.encryption=${encodeURIComponent(JSON.stringify({ id, key: b64(key) }))}; last=2`;

describe("msalCookie", () => {
  it("reads the id and key, and gives null for a missing or broken cookie", () => {
    expect(msalCookie(cookies("k1"))).toEqual({ id: "k1", key: b64(rawKey) });
    expect(msalCookie("a=b")).toBeNull();
    expect(msalCookie("msal.cache.encryption=%7Bbroken")).toBeNull();
  });
});

describe("readMsalCache", () => {
  it("decrypts entries with and without the client id in their key", async () => {
    const rt = JSON.stringify({ credentialType: "RefreshToken", secret: "rt-secret-0123456789abcdef", expiresOn: "1800000000" });
    const account = JSON.stringify({ username: "someone" });
    const items = { [RT_KEY]: await seal(rawKey, "k1", RT_KEY, rt), [ACCOUNT_KEY]: await seal(rawKey, "k1", ACCOUNT_KEY, account), "unrelated": "x" };
    expect(await readMsalCache(items, cookies("k1"))).toEqual({ [RT_KEY]: rt, [ACCOUNT_KEY]: account });
  });
  it("passes plain entries through (the older sessionStorage cache)", async () => {
    const plain = JSON.stringify({ secret: "rt-plain-0123456789abcdef" });
    expect(await readMsalCache({ [RT_KEY]: plain, "msal.account.keys": "[]", "msal.version": "5.10.1" }, "")).toEqual({ [RT_KEY]: plain, "msal.account.keys": "[]", "msal.version": "5.10.1" });
  });
  it("leaves out entries it cannot read: no cookie, another session's key, a wrong key", async () => {
    const sealed = await seal(rawKey, "k1", RT_KEY, JSON.stringify({ secret: "rt-secret-0123456789abcdef" }));
    expect(await readMsalCache({ [RT_KEY]: sealed }, "")).toEqual({});
    expect(await readMsalCache({ [RT_KEY]: sealed }, cookies("k2"))).toEqual({});
    expect(await readMsalCache({ [RT_KEY]: sealed }, cookies("k1", crypto.getRandomValues(new Uint8Array(32))))).toEqual({});
  });
});
