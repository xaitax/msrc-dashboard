# Changelog

## 0.6.2 (2026-12-13)

### Added

- **Cases.** Filter by stage, drafts, unread portal messages or flags. Search products, status reasons, impact, bounty status, dates and points. Sort by portal modification time, submission date or points.
- **Case details.** See the status reason, external tracking ID, AI harm category and individual product components when available. Search by component name or version.

### Changed

- **Cases overview.** Closed cases appear in a collapsible table below the board. The Closed cases shortcut also reopens the table.
- **Profile.** Grouped public recognition and account details, added theme previews and a direct link to edit your MSRC profile. You can hide email and location again without leaving the page.

### Fixed

- **Portal internals.** The page opens before the first sync and distinguishes published AI settings from actual report outcomes. Flags described only in the portal scripts now show “Not published” in the value column.
- **Attachments.** Case timelines and draft file lists show failed and in-progress uploads. Only completed uploads are labelled as uploaded.
- **Case details.** Closed reports no longer count as active. The latest list takes precedence for status, requests for information, survey availability and unread counts. Awards and points now agree across case details, Recognition and export when details lag.
- **Sign-in status.** The dashboard checks again when you return from the portal. It now distinguishes a missing background response, blocked site access and a sign-in that needs renewing. You can retry the check from the dashboard.
- **First sync.** Progress updates stay visible during fast syncs. Accounts with no submitted cases now reach the board and can open drafts after sync finishes.

## 0.6.1 (2026-12-11)

### Fixed

- **Open in portal.** After a browser restart the portal asked you to sign in again, although the dashboard was still signed in. The dashboard now hands its sign-in to a signed-out portal tab.

## 0.6.0 (2026-12-11)

### Added

- **Recognition.** See awards and case points side by side, with per-case details, open and closed award amounts, and the default payout provider. Missing amounts are marked explicitly.
- **Published lists.** Browse and search MSRC’s leaderboards, historical rankings, and fiscal-year honourable mentions. Select an edition to inspect entries matching your preferred name.
- **Case views.** Show all cases, those needing your reply, those updated in the last 7 days, or the open ones, matching the portal’s summary tiles.
- **Message topics.** Messages show their topic (Case status, Bounty, Email communication and so on).
- **Feedback survey.** A case links to MSRC’s satisfaction survey while it is open.
- **Account verification.** Profile shows whether MSRC has verified your account.
- **Firefox build (experimental).** Releases include `msrc-dashboard-<version>-firefox.zip`, and `npm run build:firefox` writes `dist-firefox/`. It has not been tested in Firefox yet.

### Improved

- **Sign-in renews itself.** A sign-in used to end 14 days after you logged in to the portal. Each token refresh now starts a new 14 days, and the sync tooltip shows the end date. The dashboard no longer copies its session into portal tabs.

### Fixed

- **Sign-in fixed.** The portal moved its login to encrypted browser storage, so the dashboard no longer noticed a new sign-in and stayed signed out. It reads the new storage now.
- **Flagged messages.** Messages flagged in the portal were missing on some cases. They now show with a red marker, and any message can be flagged or unflagged from the case page. A message you marked “response required” says so.

## 0.5.0 (2026-11-24)

### Added

- **Dark mode.** Follow your system theme or choose Light or Dark under **Profile → Appearance**. Your choice applies across dashboard tabs.
- **GitHub update notices.** A daily check shows a dismissible banner when a newer stable release is available. Check manually from **Profile → About MSRC Dashboard**.
- **Recognition totals.** The header shows your points and total bounty awards. Select either to open Recognition.

### Improved

- **Cases.** Color-coded stage headers and dated updates make the board easier to scan. Latest changes fits the available width and shows one update per case, newest first, even after you’ve seen it.
- **Activity.** Each day shows an update count. Rows link to their cases and distinguish events with aligned timestamps and colored icons, including red flags and gold recognition points.

### Fixed

- **Points and bounty history.** First entries show the recorded points, bounty status, amount, or program. Later changes show both values. Desktop notifications use the same wording.
- **Activity previews.** Grouped updates keep their unseen indicator until all incoming updates are seen. When a reply and a field change share a timestamp, the case preview shows the reply.

## 0.4.0 (2026-11-21)

### Added

- **Private notes and Unicode tags.** Add a note or tag from the case header, reuse existing tags, and click a tag to filter the board. Search covers notes and tags, and cases can be sorted by latest activity, tag, or title. Notes and tags stay in the browser and are excluded from exports.
- **CVSS scores.** Case details calculate base, temporal, and environmental scores from CVSS 3.0 and 3.1 report vectors when the corresponding metrics are present. Linked CVEs show Microsoft's published scores, severity, and exploitability when available, with a link to the advisory.
- **MSRC notifications.** Opening a case marks its portal bell notifications from before the last sync as read. Use **Clear MSRC bell** in Activity to clear the full portal notification list.
- **Flagged messages.** Jump to the flagged messages MSRC lists for a case. **Unflag** checks with MSRC again and shows whether the flag was removed.

### Improved

- **Navigation.** A more compact header groups the main views and keeps Search, Sync, Export, and New report close at hand.
- **Cases board.** Open cards align submission age, MSRC activity, and the latest event across stages. The always-visible **Closed cases** table separates outcome, CVE, and last activity, with a shortcut from the toolbar.
- **Latest changes.** Unseen items appear first, and recent history stays visible after you've caught up.
- **Case pages.** A status sidebar groups the case clock, next steps, bounty, technical details, and planned disclosures. The 90-day mark is easier to scan, with routine MSRC guidance available on demand and action requests shown prominently.
- **Report and timeline navigation.** Jump to the latest timeline entry or directly to a section of the report. The timeline groups updates by date, distinguishes messages, status changes, and uploads, and collapses older automated messages for easier scanning.

### Fixed

- Files uploaded after submission now appear in the case timeline and Files tab, including updated uploads with the same filename. **Sync now** refreshes case details and attachments.
- Activity describes flag changes as changes to a case's flagged-message indicator, including in older entries.

## 0.3.0 (2026-11-13)

### Added

- Case pages show the recorded cross-tenant impact and Windows Insider Canary reproduction answers.
- The report editor includes the portal's active-exploit discovery and scale fields, optional AI conversation ID, and link and CVSS limits.
- A report-wide Markdown preview is available from the new report's side panel, alongside the per-field Write/Preview tabs.
- The call stack field has its own Markdown preview, and the report-wide preview renders it the same way.
- The new-report form follows the portal's section order, puts attachments with the proof of concept, and uses the portal's 200-character title limit. Section headings and spacing have been refined.
- Before final submission, the dashboard can run MSRC's own AI case assessment and quality gates. It saves the report as a draft, shows the advice, then still requires typed confirmation to submit. A failed check can be bypassed explicitly.

## 0.2.2 (2026-11-12)

### Added

- **Time with MSRC.** Each open case counts its days against the 90-day mark common in
  coordinated disclosure (MSRC itself sets no fixed deadline). Board cards are tagged from 14 days
  before the mark ("Day 83 of 90") and after it ("Day 141, past 90"). They are also tagged when
  MSRC has been silent for 30 days ("MSRC silent since submission", "MSRC silent for 45 days"), or
  hasn't answered your message for 14 days ("No reply for 15 days"). The case page shows the day
  count with a bar to the mark, and when MSRC last wrote or changed the status. The clock stops
  once the case is complete or its CVE is public.
- **Screenshots** in the README: real cases, with identifying details scrambled and blurred.

### Fixed

- The header fit only from about 1360 px wide: the rules that hide the points and bounty chips on
  narrower windows never applied. It now fits at any desktop width; the search box gives way
  first, and below about 1120 px the header wraps onto two rows.
- The board's stage columns wrap onto a second row instead of widening the page.

## 0.2.1 (2026-11-12)

### Added

- **Action required.** When MSRC puts a case on hold until you reply, the board card gets a red
  badge, the case page shows what MSRC needs with a "Reply to MSRC" button, and the notification
  says "Action required: MSRC needs more information from you".
- **MSRC's word on each case.** The case page shows MSRC's banner for the case, read live as the
  portal does, and the portal's explanation of the status and the next step.
- **Planned disclosures.** Add, change or cancel a planned talk or blog post on a submitted case,
  as on the portal's Disclosure tab. Each change goes through a dialog; cancelling asks first,
  because a cancelled disclosure can't be reopened. This replaces the read-only Disclosure field.
- **MSRC announcements.** The portal's site-wide alert and banners appear at the top of the
  dashboard. Each can be dismissed; a changed text shows again.
- **Portal internals.** A page linked from Profile that shows what the portal publishes about
  itself: its AI pre-screening setup and categories, the environments and API hosts compiled into
  its script, its feature flags with MSRC's descriptions, its server switches, and the CVEs marked
  as actively exploited. Read without your session.

### Changed

- Clicking "MSRC Dashboard" in the header opens the Cases board and clears the search.
- A status-reason change is notified in plain words ("MSRC no longer needs information from you").

### Fixed

- The header no longer scrolls sideways in windows narrower than about 1600 px. As the window
  narrows, the search box shrinks, then the sync status, the awarded total and the points total
  hide. A sync error still shows.

## 0.2.0 (2026-11-12)

First release.

- Board of your cases by MSRC stage, with what changed since your last visit.
- Case page with every portal field and one timeline of messages, status changes and uploads.
- Desktop notifications for replies, status and bounty changes, and new CVEs.
- Public CVEs from the Security Update Guide that credit you, matched to the likely case.
- Recognition points, leaderboards and bounty totals.
- Report form with drafts on MSRC, local autosave, encrypted attachments and a confirmed submit.
- Messages to MSRC from each case, with a preview before sending.
- JSON export of all your cases, with a field guide for an LLM.
- Session kept alive in the background, so there's no daily sign-in.
