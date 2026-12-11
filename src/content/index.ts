// Content script on https://msrc.microsoft.com/report/* (top frame, document_start).
// Publishes this tab's MSAL login to the service worker, presses the portal's
// "Sign in" button for a background re-login, and gives a signed-out portal the
// dashboard's login. The portal keeps its cache encrypted in localStorage under
// a per-browser-session key (a cookie), so its own login is gone after every
// browser restart. Its MSAL also accepts plain entries, which is how the
// stored login is handed over.
import { send, type Msg } from "../shared/protocol";
import { isMsalKey, readMsalCache } from "../shared/msal";
import { MSRC_ORIGIN } from "../shared/urls";

function msalItems(store: Storage): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k || !isMsalKey(k)) continue;
      const v = store.getItem(k);
      if (v !== null) out[k] = v;
    }
  } catch {
    // storage disabled
  }
  return out;
}

const hasRefreshToken = (e: Record<string, string>) => Object.keys(e).some((k) => /refreshtoken/i.test(k));

/** The live login is in localStorage (encrypted); sessionStorage is the older
 *  place and may still hold entries this extension once seeded. */
async function readMsal(): Promise<Record<string, string>> {
  const live = await readMsalCache(msalItems(localStorage), document.cookie);
  return hasRefreshToken(live) ? live : { ...(await readMsalCache(msalItems(sessionStorage), "")), ...live };
}

/** Before the portal's scripts start: if this tab has no readable login, write
 *  the dashboard's stored one as plain entries. Entries the portal can no
 *  longer decrypt are replaced; a live login is never touched. */
async function seed(): Promise<void> {
  if (hasRefreshToken(await readMsalCache(msalItems(localStorage), document.cookie))) return;
  const snap = (await send({ type: "snapshot:get" })) as Record<string, string> | undefined;
  if (!snap || !hasRefreshToken(snap)) return;
  // A login may have appeared while waiting for the answer.
  if (hasRefreshToken(await readMsalCache(msalItems(localStorage), document.cookie))) return;
  for (const [k, v] of Object.entries(snap)) {
    if (!isMsalKey(k)) continue;
    try {
      localStorage.setItem(k, v);
    } catch {
      // storage full or disabled: best effort
    }
  }
}

function push(): void {
  void readMsal().then((entries) => send({ type: "snapshot:push", entries }));
}

/** Background re-login: the signed-out portal only starts MSAL's login on a click. */
function pressSignIn(): boolean {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("button"));
  const target = buttons.find((b) => /sign in to report your vulnerability/i.test(b.textContent ?? "")) ?? buttons.find((b) => /^please sign in$/i.test((b.textContent ?? "").trim()));
  if (!target) return false;
  target.click();
  return true;
}

if (location.origin === MSRC_ORIGIN) {
  chrome.runtime.onMessage.addListener((msg: Msg, _sender, sendResponse) => {
    if (msg?.type === "relogin:start") sendResponse(pressSignIn());
    return false;
  });
  void seed().finally(() => {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", push, { once: true });
    else push();
    window.addEventListener("pagehide", push);
    setInterval(push, 5 * 60 * 1000);
    // MSAL finishes a redirect login some seconds after load; catch that too.
    for (const ms of [2000, 5000, 15_000, 30_000]) setTimeout(push, ms);
  });
}
