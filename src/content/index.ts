// Content script on https://msrc.microsoft.com/report/* (top frame, document_start).
// Publishes this tab's MSAL login to the service worker, and presses the
// portal's "Sign in" button for a background re-login. It only reads the
// portal's storage: the portal keeps its cache encrypted in localStorage under
// a per-browser-session key, so a tab can no longer be seeded from outside.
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
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", push, { once: true });
  else push();
  window.addEventListener("pagehide", push);
  setInterval(push, 5 * 60 * 1000);
  // MSAL finishes a redirect login some seconds after load; catch that too.
  for (const ms of [2000, 5000, 15_000, 30_000]) setTimeout(push, ms);
}
