# MSRC Dashboard

## Executive summary

MSRC Dashboard is a browser extension for researchers who report vulnerabilities to Microsoft. Sign
in to the MSRC Researcher Portal once, then draft reports, send evidence and follow your cases from
one workspace. The extension renews your session in the background and sends desktop notifications
when a case changes. You can open the original portal from any case.

> [!IMPORTANT]
> **Unofficial, independent project.** MSRC Dashboard is not affiliated with or endorsed by
> Microsoft or the Microsoft Security Response Center (MSRC).

[Install the extension](#install) · [Security and privacy](#security-and-privacy) · [MIT license](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/board-dark.webp">
  <img src="screenshots/board.webp" alt="Case board with recent changes above reports grouped by MSRC stage.">
</picture>

[Light](screenshots/board.webp) · [Dark](screenshots/board-dark.webp)

The board shows what changed most recently, which cases need a reply, and how long each has been
open. Filter by tag, sort by last activity, or press `/` to search case titles, notes and tags.
Switch the view to the cases that need your reply, changed in the last 7 days, or are still open.
The screenshots throughout this tour use fictional sample data.

## Dashboard tour

### Activity

See when MSRC replied, a case changed stage, or a bounty entered review. The feed groups updates
by day and keeps them visible after you read them. Filter by MSRC messages, case changes, or your
own activity. Open an update to go directly to its case.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/activity-dark.webp">
  <img src="screenshots/activity.webp" alt="Activity feed with dated groups, event times and links to the affected cases.">
</picture>

[Light](screenshots/activity.webp) · [Dark](screenshots/activity-dark.webp)

### Case details

Open a case to see its stage, time until the 90-day mark, last MSRC activity and the next step.
Manage a planned disclosure, inspect CVSS scores, or check the reported cross-tenant impact and
Windows Insider Canary reproduction answers. While MSRC’s feedback survey for a case is open, the
case links to it. Add a private note or Unicode tags to track a
component, service or follow-up. These stay in your browser and are excluded from exports.
Use `j` and `k` to step between cases.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/case-dark.webp">
  <img src="screenshots/case.webp" alt="Case detail with its stage, report information and MSRC status guidance.">
</picture>

[Light](screenshots/case.webp) · [Dark](screenshots/case-dark.webp)

### Messages and evidence

Read replies, status changes and file uploads in a single timeline, including evidence added after
submission. Messages show their topic, and flagged ones carry a red marker: jump to them, or flag
and unflag any message. Write a Markdown reply and review it before sending.
Opening a case marks its synced portal bell notifications as read. Use **Clear MSRC bell** in
Activity to clear notifications across all cases.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/timeline-dark.webp">
  <img src="screenshots/timeline.webp" alt="A case timeline showing the order of correspondence and uploaded evidence.">
</picture>

[Light](screenshots/timeline.webp) · [Dark](screenshots/timeline-dark.webp)

### Report editor

Write a report in the portal’s section order, preview Markdown and use the checklist to find missing
fields. The editor autosaves text locally and encrypts attachments before upload. You can save a
draft to MSRC or run its AI assessment and quality checks, which save a draft first. Preview the
full report before confirming submission.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/report-dark.webp">
  <img src="screenshots/report.webp" alt="The new report editor with a sample draft and a checklist of submission requirements.">
</picture>

[Light](screenshots/report.webp) · [Dark](screenshots/report-dark.webp)

### Recognition and bounties

See your recorded awards, pending bounty decisions and recognition points. Open **Case points** to
see which cases contributed. **Published lists** lets you browse MSRC’s leaderboards and Special
Mentions by edition. Entries that share your preferred name are labelled as name matches because the
public lists omit researcher IDs.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/recognition-dark.webp">
  <img src="screenshots/recognition.webp" alt="Recognition overview with award totals, case points, bounty reviews and published name matches.">
</picture>

[Light](screenshots/recognition.webp) · [Dark](screenshots/recognition-dark.webp)

### Other tools

- **Public CVEs.** The dashboard checks Microsoft’s Security Update Guide for acknowledgements and
  suggests case matches for you to confirm. Linked advisories include Microsoft’s published severity
  and scores where available.
- **Exports.** Download all cases or a selection as JSON, with report text, messages, status history,
  attachment names and a field guide for analysis.
- **Profile.** See whether MSRC has verified your account. Follow the system theme or choose Light
  or Dark under **Appearance**. **Portal
  internals** shows the portal’s published feature flags, environments and AI pre-screening settings.
- **Sync and announcements.** The extension checks for changes every two minutes and runs a full
  refresh every six hours. Portal announcements appear at the top of the dashboard.

## Install

You need a Chromium browser, version 120 or later (Brave, Chrome, Edge).

If you have a `dist/` folder (a prebuilt copy), skip to step 3. Otherwise build it, which needs
Node.js 22.12 or later:

1. `npm ci`
2. `npm run build` (writes `dist/`)
3. Open `brave://extensions` (or `chrome://extensions`), turn on **Developer mode**, click
   **Load unpacked** and pick the `dist/` folder.
4. Sign in on the [portal](https://msrc.microsoft.com/report/vulnerability) once, in a normal tab.
5. Click the extension's toolbar icon to open the dashboard. The first load reads all your cases
   and messages and takes about a minute.

Keep Developer mode on. With it off, Brave and Chrome may disable unpacked extensions on restart.

### Firefox (experimental)

Releases also include `msrc-dashboard-<version>-firefox.zip` for Firefox 128 or later, and
`npm run build:firefox` writes the same files to `dist-firefox/`. This build has not been tested
in Firefox yet. Release versions of Firefox only load unsigned add-ons temporarily: open
`about:debugging`, choose **This Firefox** → **Load Temporary Add-on** and pick the zip. It is
removed when Firefox restarts.

### Updates

While you use the dashboard, it checks the latest stable GitHub release daily. When a newer
version is available, a notice links to its release notes and download. Dismissing the notice
hides it for that version. You can also choose **Check for updates** under **Profile → About
MSRC Dashboard**.

To install an update, download the `msrc-dashboard-<version>.zip` asset from
[GitHub Releases](https://github.com/xaitax/msrc-dashboard/releases). Extract it and copy the
contents of the folder containing `manifest.json` into the extension folder you already loaded.
Then click **Reload** on the extension's card in `brave://extensions` or `chrome://extensions`.
Using the same folder keeps your local cases, notes, and settings. See the
[changelog](CHANGELOG.md) for the changes in each version.

## Security and privacy

Read this before installing.

- **Your MSRC session is stored unencrypted.** To stay signed in, the extension keeps a copy of
  the portal's session, including its refresh token, in the extension's storage inside your browser
  profile. Anyone who can read that profile can act as you on the portal until the token expires.
  Use it only in a profile you trust.
- **The portal's sign-in is shared with the dashboard.** On `msrc.microsoft.com/report` the
  extension reads the portal's own token cache (decrypting it with the portal's session cookie).
  When a portal tab opens signed out, for example after a browser restart, it writes the
  dashboard's stored sign-in into that tab's storage so you don't have to sign in again. It never
  touches a portal tab that is already signed in.
- **Local storage.** Cases, messages, notes, tags and settings live in the browser's own storage.
  The dashboard contacts Microsoft's portal, API and sign-in service for case work. Notes and tags
  are not encrypted separately. Removing the extension or clearing its storage deletes them.
- **GitHub update checks.** The dashboard reads public release metadata from `api.github.com`.
  It compares versions locally. The request contains no case data, installed version, or sign-in
  credentials. There is no telemetry.
- **The public CVE check sends nothing about you.** It reads the Security Update Guide without
  signing in, and matches your credit name on your machine.
- **Writing to MSRC.** Saving a server draft, attaching a file, submitting a report, sending a
  message or changing a planned disclosure each takes an explicit action. Submissions, attachments,
  replies and disclosure cancellations ask for confirmation. Opening a case marks its synced portal
  notifications as read.
- **Exports contain your portal case data** (titles, report text, messages), but not login tokens or
  private notes and tags.

Removing the extension deletes everything it stored.

## Development

```
npm ci
npm run build        # dist/, load it unpacked
npm run watch        # rebuild on change (restart for changes in static/)
npm test             # Vitest; no network
npm run typecheck
```

- `src/background/`: the service worker (session, sync, notifications).
- `src/content/`: the content script on portal pages (session hand-off, background sign-in).
- `src/dashboard/`: the Preact UI.
- `src/core/`: pure logic, most of it unit-tested.
- `tests/`: synthetic data only.

The portal's GraphQL gateway accepts only its own query texts, so the queries in
`src/background/queries.ts` are verbatim copies and must not be reformatted.

## Thanks

Thanks to [TinySec](https://x.com/TinySecEx) for the inspiration. His
[msrc-ext](https://github.com/tinysec/msrc-ext), an extension for the MSRC Researcher Portal,
showed how much a browser extension can add to it.
