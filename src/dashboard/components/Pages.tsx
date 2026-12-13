import { useEffect, useState } from "preact/hooks";
import { Recognition, type RecognitionLocation } from "./Recognition";
import type { Extras, ProfileSummary } from "../../background/extras";
import { send } from "../../shared/protocol";
import { MSRC_ORIGIN, PORTAL_REPORTS } from "../../shared/urls";
import type { ViewModel } from "../data";
import { when } from "../format";
import type { useAppearance } from "../useAppearance";
import type { ReleaseUpdate } from "../useReleaseUpdate";
import { ReleaseDetails } from "./ReleaseUpdate";
import { CaseIcon } from "./CaseIcon";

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

export function RecognitionPage({ view, lists }: { view: ViewModel; lists?: RecognitionLocation }) {
  const [extras, busy, refresh] = useExtras();
  return <Recognition view={view} lists={lists} extras={extras} busy={busy} refresh={refresh} />;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const words = parts.length > 1 ? [parts[0]!, parts.at(-1)!] : parts;
  return words.map((word) => [...word][0]).join("").toUpperCase();
}

function ProfileLink({ href, social }: { href: string; social?: boolean }) {
  let url: URL;
  try { url = new URL(href); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.host.replace(/^www\./, "");
  const label = social && host === "linkedin.com" ? "LinkedIn" : host + url.pathname.replace(/\/$/, "");
  return (
    <a href={url.href} title={url.href} target="_blank" rel="noopener noreferrer">
      <CaseIcon name={social ? "link" : "globe"} />{label}
    </a>
  );
}

function Identity({ profile: p, busy }: { profile: ProfileSummary | null; busy: boolean }) {
  const letters = p && initials(p.name);
  return (
    <section class="profile-identity" aria-label="Researcher profile">
      <svg class="profile-wave" viewBox="0 0 510 140" preserveAspectRatio="none" fill="none" stroke="currentColor" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <path key={i} d={`M0 ${105 + i * 3} C150 ${50 - i * 6} 176 ${210 + i * 3} 315 ${82 - i * 3} S460 ${16 + i * 8} 540 ${40 + i * 6}`} />
        ))}
      </svg>
      <span class="profile-avatar" aria-hidden="true">{letters || <CaseIcon name="person" />}</span>
      <div class="profile-person">
        <div class="profile-name">
          <h2>{p ? p.name || "MSRC researcher" : busy ? "Loading profile…" : "Profile unavailable"}</h2>
          {p?.verified === true && <span class="profile-verified"><CaseIcon name="verified" />Verified</span>}
          {p?.verified === false && <span class="profile-unverified">Not verified</span>}
        </div>
        {p && <div class="profile-links">
          {p.verified === false && <a href={PORTAL_REPORTS} target="_blank" rel="noopener noreferrer">Verify in MSRC <CaseIcon name="external" /></a>}
          {p.socialUrl && <ProfileLink href={p.socialUrl} social />}
          {p.websites.map((href) => <ProfileLink key={href} href={href} />)}
        </div>}
      </div>
      <a class="btn profile-edit" href={MSRC_ORIGIN + "/profile"} target="_blank" rel="noopener noreferrer">
        {p ? "Edit in MSRC" : "Open MSRC profile"} <CaseIcon name="external" />
      </a>
    </section>
  );
}

function PublicRecognition({ profile: p }: { profile: ProfileSummary }) {
  const preference = p.recognitionPreference;
  const anonymous = preference === "AnonymousForPublicRecognition";
  const optedOut = preference === "OptoutFromPublicRecognitionPrograms";
  const preferred = preference === "PreferedNameForPublicRecognition";
  const mode = optedOut ? "Opted out" : anonymous ? "Anonymous" : preferred ? "Preferred name" : "Not set";
  return (
    <section class="profile-card" aria-labelledby="profile-recognition">
      <h2 id="profile-recognition"><CaseIcon name="award" />Public recognition</h2>
      <dl class="profile-fields">
        <div><dt>Leaderboard &amp; Special Mentions</dt><dd>{optedOut ? "Not listed" : anonymous ? "Anonymous" : p.publicName || "Not set"}</dd></div>
        <div><dt>Recognition preference</dt><dd>{mode}</dd></div>
        <div><dt>Report acknowledgement</dt><dd>{p.reportDefaults?.ack?.name || "Not set"}</dd></div>
      </dl>
    </section>
  );
}

function subscriptionLabel({ type, delivery, digest }: ProfileSummary["subscriptions"][number]) {
  const name = type === "CommsHub.MessageNotification" || type === "NewMessage" ? "Messages"
    : type.replace(/^CommsHub\./, "").replace(/([a-z])([A-Z])/g, "$1 $2");
  const schedule = [digest, delivery].filter(Boolean).join(" ").toLowerCase();
  return [name, schedule.charAt(0).toUpperCase() + schedule.slice(1)].filter(Boolean).join(" · ");
}

function AccountDetails({ profile: p, busy, reveal, onToggle }: {
  profile: ProfileSummary; busy: boolean; reveal: boolean; onToggle: () => void;
}) {
  return (
    <section class="profile-card" aria-labelledby="profile-account">
      <h2 id="profile-account"><CaseIcon name="person" />Account details</h2>
      <dl class="profile-fields">
        <div><dt>Bounty payouts</dt><dd>{p.payout || (p.payoutStatus === "unset" ? "Not set" : "Unavailable")}</dd></div>
        <div>
          <dt>Portal notifications</dt>
          <dd>
            {p.subscriptions.length ? p.subscriptions.map((s, i) => <span key={i} class="block">{subscriptionLabel(s)}</span>)
              : p.subscriptionsStale ? "Unavailable" : "None"}
            {p.subscriptionsStale && p.subscriptions.length > 0 && <span class="muted small">Last known settings</span>}
          </dd>
        </div>
        <div>
          <dt>Email and location</dt>
          <dd>
            <button class="link profile-reveal" type="button" aria-expanded={reveal} disabled={busy}
              aria-label={reveal ? "Hide email and location" : "Show email and location"} onClick={onToggle}>
              <CaseIcon name="eye" />{reveal ? "Hide" : "Show"}
            </button>
            {reveal && <div class="profile-contact">{p.private.email || "No email set"}<br />{p.private.location || "No location set"}</div>}
          </dd>
        </div>
      </dl>
    </section>
  );
}

type Theme = ReturnType<typeof useAppearance>;

function AppearancePicker({ appearance }: { appearance: Theme }) {
  return (
    <section class="profile-card profile-appearance" aria-labelledby="profile-appearance">
      <h2 id="profile-appearance"><CaseIcon name="display" />Appearance</h2>
      <div class="theme-options" role="radiogroup" aria-labelledby="profile-appearance">
        {(["system", "light", "dark"] as const).map((value) => (
          <label class="theme-option" key={value}>
            <input class="sr-only" type="radio" name="appearance" value={value} checked={appearance.preference === value}
              onChange={() => appearance.choose(value)} />
            <span class={`theme-preview theme-preview--${value}`} aria-hidden="true">
              <span class="theme-window" />
              {value === "system" && <span class="theme-window theme-window--dark" />}
            </span>
            <span class="theme-name">{value.charAt(0).toUpperCase() + value.slice(1)}</span>
          </label>
        ))}
      </div>
      <p class="muted">Saved in this browser. {appearance.preference === "system" && `System is currently ${appearance.systemDark ? "dark" : "light"}.`}</p>
    </section>
  );
}

function About({ update }: { update: ReleaseUpdate }) {
  return (
    <section class="profile-card profile-about" aria-labelledby="profile-about-title">
      <h2 id="profile-about-title"><span class="brand__mark" aria-hidden="true" />MSRC Dashboard
        <span class="profile-version"><span class="sr-only">Installed version </span>v{update.installed}</span>
      </h2>
      <p>By <a href="https://github.com/xaitax" target="_blank" rel="noopener noreferrer">Alex Hagenah (@xaitax)</a>
        <span class="muted"> · </span><a href="https://github.com/xaitax/msrc-dashboard" target="_blank" rel="noopener noreferrer">GitHub <CaseIcon name="external" /></a>
      </p>
      <p class="muted">Independent project, unaffiliated with Microsoft or MSRC.</p>
      <ReleaseDetails update={update} />
    </section>
  );
}

export function ProfilePage({ appearance, update }: { appearance: Theme; update: ReleaseUpdate }) {
  const [x, busy, refresh] = useExtras();
  const [reveal, setReveal] = useState(false);
  const p = x?.profile ?? null;
  const checked = x?.fetchedAt ? when(new Date(x.fetchedAt).toISOString()) : null;
  return (
    <main class="page profile">
      <header class="profile-head">
        <h1 class="page__title">Profile</h1>
        <span class="muted" role="status">{busy ? "Checking MSRC…" : checked && `Checked ${checked.replace(/^Today /, "today at ")}`}</span>
        <button class="btn" type="button" onClick={() => { setReveal(false); refresh(); }} disabled={busy}><CaseIcon name="refresh" />Refresh</button>
      </header>
      {x?.error && <p class="is-err" role="alert">{x.error}</p>}
      <Identity profile={p} busy={busy} />
      <div class="profile-columns">
        {p && <div class="profile-details">
          <PublicRecognition profile={p} />
          <AccountDetails profile={p} busy={busy} reveal={reveal} onToggle={() => setReveal(!reveal)} />
        </div>}
        <div class="profile-settings">
          <AppearancePicker appearance={appearance} />
          <a href="#internals" class="profile-card profile-internals">
            <CaseIcon name="code" />
            <span><strong>Portal internals</strong>Public settings and feature flags</span>
            <CaseIcon name="next" />
          </a>
          <About update={update} />
        </div>
      </div>
    </main>
  );
}
