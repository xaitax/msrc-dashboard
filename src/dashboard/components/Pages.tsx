import { useEffect, useState } from "preact/hooks";
import { Recognition, type RecognitionLocation } from "./Recognition";
import type { Extras } from "../../background/extras";
import { send } from "../../shared/protocol";
import { PORTAL_REPORTS } from "../../shared/urls";
import type { ViewModel } from "../data";
import { when } from "../format";
import type { Appearance } from "../appearance";
import type { useAppearance } from "../useAppearance";
import type { ReleaseUpdate } from "../useReleaseUpdate";
import { ReleaseDetails } from "./ReleaseUpdate";

/* ---------------- shared: extras loader ---------------- */

function useExtras(): [Extras | null, boolean, () => void] {
  const [data, setData] = useState<Extras | null>(null);
  const [busy, setBusy] = useState(true);
  const load = (force: boolean) => {
    setBusy(true);
    void send<Extras>({ type: "extras:get", force })
      .then((x) => setData(x ?? null))
      .finally(() => setBusy(false));
  };
  useEffect(() => load(false), []);
  return [data, busy, () => load(true)];
}

function Fetched({ x, busy, onRefresh }: { x: Extras | null; busy: boolean; onRefresh: () => void }) {
  return (
    <p class="page__meta">
      {busy ? "Loading from MSRC…" : x?.fetchedAt ? `Checked ${when(new Date(x.fetchedAt).toISOString())}` : "Not loaded yet"}
      {x?.error && <span class="is-err"> · {x.error}</span>}
      <button class="link" onClick={onRefresh} disabled={busy}>
        Refresh
      </button>
    </p>
  );
}

export function RecognitionPage({ view, lists }: { view: ViewModel; lists?: RecognitionLocation }) {
  const [extras, busy, refresh] = useExtras();
  return <Recognition view={view} lists={lists} extras={extras} busy={busy} refresh={refresh} />;
}

/* ---------------- Profile ---------------- */

export function ProfilePage({ appearance, update }: { appearance: ReturnType<typeof useAppearance>; update: ReleaseUpdate }) {
  const [x, busy, refresh] = useExtras();
  const [reveal, setReveal] = useState(false);
  const p = x?.profile;
  return (
    <main class="page page--narrow">
      <header class="page__head">
        <h1 class="page__title">Profile</h1>
        <p class="page__lead">Appearance is saved in this browser. You can update your researcher details in the MSRC portal.</p>
        <Fetched x={x} busy={busy} onRefresh={refresh} />
      </header>
      <div class="profile-appearance">
        <label for="dashboard-appearance">Appearance</label>
        <select id="dashboard-appearance" class="input" value={appearance.preference}
          onChange={(e) => appearance.choose(e.currentTarget.value as Appearance)}>
          <option value="system">System (currently {appearance.systemDark ? "dark" : "light"})</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      {p && (
        <dl class="profile">
          <div>
            <dt>Name</dt>
            <dd>{p.name || "—"}</dd>
          </div>
          <div>
            <dt>Leaderboard and Special Mentions name</dt>
            <dd>{p.publicName || (p.recognitionPreference === "AnonymousForPublicRecognition" ? "Anonymous" : "Not set")}</dd>
          </div>
          {p.reportDefaults?.ack?.name && <div>
            <dt>Default report acknowledgement</dt>
            <dd>{p.reportDefaults.ack.name}</dd>
          </div>}
          <div>
            <dt>Recognition preference</dt>
            <dd>{p.recognitionPreference === "PreferedNameForPublicRecognition" ? "Use my preferred name" : p.recognitionPreference === "AnonymousForPublicRecognition" ? "Anonymous" : (p.recognitionPreference ?? "—")}</dd>
          </div>
          <div>
            <dt>Social profile</dt>
            <dd>{p.socialUrl && /^https:\/\//.test(p.socialUrl) ? <a href={p.socialUrl} target="_blank" rel="noopener">{p.socialUrl}</a> : "—"}</dd>
          </div>
          <div>
            <dt>Websites</dt>
            <dd>
              {p.websites.length
                ? p.websites.map((w) => (
                    <a key={w} href={w} target="_blank" rel="noopener" class="block">
                      {w}
                    </a>
                  ))
                : "—"}
            </dd>
          </div>
          {typeof p.verified === "boolean" && <div>
            <dt>Account verification</dt>
            <dd>{p.verified ? "Verified" : <>Not verified. MSRC asks for it: <a href={PORTAL_REPORTS} target="_blank" rel="noopener">verify in the portal</a></>}</dd>
          </div>}
          <div>
            <dt>Bounty payouts</dt>
            <dd>{p.payout ?? "—"}</dd>
          </div>
          <div>
            <dt>Portal notifications</dt>
            <dd>{p.subscriptions.length ? p.subscriptions.map((s) => `${s.type} by ${s.delivery.toLowerCase()} (${s.digest.toLowerCase()})`).join("; ") : p.subscriptionsStale ? "Unavailable" : "—"}</dd>
          </div>
          <div>
            <dt>Email and location</dt>
            <dd>
              {reveal ? (
                <>
                  {p.private.email ?? "—"}
                  <br />
                  {p.private.location ?? "—"}
                </>
              ) : (
                <button class="link" onClick={() => setReveal(true)}>
                  Show
                </button>
              )}
            </dd>
          </div>
        </dl>
      )}
      <p class="page__foot">
        <a href="#internals">Portal internals</a>
        <span class="muted">: what the portal publishes about itself, from its AI pre-screening to its test environments.</span>
      </p>
      <section class="profile-about" aria-labelledby="profile-about-title">
        <h2 id="profile-about-title">About MSRC Dashboard</h2>
        <p>
          Made by{" "}
          <a href="https://github.com/xaitax" target="_blank" rel="noopener noreferrer">Alex Hagenah (@xaitax)</a>
        </p>
        <p class="muted">An independent project, unaffiliated with Microsoft or MSRC.</p>
        <a href="https://github.com/xaitax/msrc-dashboard" target="_blank" rel="noopener noreferrer">MSRC Dashboard on GitHub</a>
        <ReleaseDetails update={update} />
      </section>
    </main>
  );
}
