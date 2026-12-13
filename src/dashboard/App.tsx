import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { errorText, send } from "../shared/protocol";
import { isGuid, isVulnId } from "../shared/ids";
import { boardColumns, caseViewCounts, inCaseView, type CaseSort, type CaseView } from "./board";
import { hasTag, tagCounts, tagKey } from "../core/annotations";
import { Board, Drafts, SinceStrip } from "./components/Board";
import { focusClosedCases } from "./components/CaseRegister";
import { CasePanel } from "./components/CasePanel";
import { CaseIcon } from "./components/CaseIcon";
import { ExportDialog } from "./components/ExportDialog";
import { Header, NAV, type Page } from "./components/Header";
import { Announcements } from "./components/Announcements";
import { InternalsPage } from "./components/Internals";
import { ProfilePage, RecognitionPage } from "./components/Pages";
import type { RecognitionLocation } from "./components/Recognition";
import { ActivityPage } from "./components/ActivityPage";
import { PublicCveStrip } from "./components/PublicCves";
import { Progress } from "./components/Progress";
import { ReportEditor } from "./components/report/ReportEditor";
import { unsavedNewTitle } from "./reportLocal";
import { pinUnseen } from "./data";
import { caseMatches } from "./caseSearch";
import { useDashboardView } from "./useDashboardView";
import { PORTAL_REPORTS } from "../shared/urls";
import { loadInternals, loadSettings } from "./portalInfo";
import { createReportApi } from "./reportApi";
import { pageToken } from "./pageToken";
import { useAppearance } from "./useAppearance";
import { useReleaseUpdate } from "./useReleaseUpdate";
import { ReleaseNotice } from "./components/ReleaseUpdate";
import { isUnseen } from "../core/derive";


type Route = { page: Exclude<Page, "recognition"> } | { page: "recognition"; lists?: RecognitionLocation } | { page: "case"; rn: string } | { page: "new" } | { page: "draft"; id: string } | { page: "internals" };

// Stable references: the components reload when these change.
const portalSettings = () => loadSettings(fetch);
const portalInternals = () => loadInternals(fetch);

function parseHash(): Route {
  const h = location.hash.replace(/^#/, "");
  const m = /^case=(VULN-\d+)$/.exec(h);
  if (m && isVulnId(m[1])) return { page: "case", rn: m[1]! };
  if (h === "new") return { page: "new" };
  if (h === "internals") return { page: "internals" };
  if (h === "recognition/lists" || h.startsWith("recognition/lists?")) {
    const params = new URLSearchParams(h.slice("recognition/lists".length));
    return { page: "recognition", lists: { edition: params.get("edition"), match: params.get("match") === "1" } };
  }
  const d = /^draft=(.+)$/.exec(h);
  if (d && isGuid(d[1])) return { page: "draft", id: d[1]! };
  const page = NAV.find(([key]) => key === h)?.[0];
  if (page) return { page };
  return { page: "cases" };
}


export function App() {
  const appearance = useAppearance();
  const releaseUpdate = useReleaseUpdate();
  const { view, readFailed, reload } = useDashboardView();
  const [route, setRoute] = useState<Route>(parseHash());
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [caseSort, setCaseSort] = useState<CaseSort>("recent");
  const [caseView, setCaseView] = useState<CaseView | "drafts">("all");
  const [exporting, setExporting] = useState(false);
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [portalReadFeedback, setPortalReadFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const [clearingPortalRead, setClearingPortalRead] = useState(false);
  const reportApi = useMemo(() => createReportApi({ fetch: (u, i) => fetch(u, i), token: pageToken }), []);
  const [now, setNow] = useState(Date.now);
  const [editorKey, setEditorKey] = useState(() => `e${Date.now()}`);
  const adopted = useRef<string | null>(null); // draft id the open editor just created
  const searchRef = useRef<HTMLInputElement | null>(null);

  const go = useCallback((hash: string) => {
    location.hash = hash;
  }, []);
  const openCase = useCallback((rn: string) => go(`case=${rn}`), [go]);
  const currentCase = route.page === "case" ? route.rn : null;
  const clearPortalNotifications = useCallback(async () => {
    if (clearingPortalRead) return;
    setClearingPortalRead(true);
    setPortalReadFeedback(null);
    try {
      const count = await reportApi.markPortalNotificationsRead();
      setPortalReadFeedback({ error: false, text: count ? `Marked ${count} MSRC portal notification${count === 1 ? "" : "s"} as read.` : "No unread MSRC portal notifications to clear." });
    } catch (e) {
      setPortalReadFeedback({ error: true, text: `Could not mark MSRC portal notifications as read: ${errorText(e)}` });
    } finally {
      setClearingPortalRead(false);
    }
  }, [clearingPortalRead, reportApi]);

  const tags = useMemo(() => tagCounts(view?.rows.map((r) => r.annotation) ?? []), [view]);
  const viewCounts = useMemo(() => caseViewCounts(view?.rows ?? [], now), [view, now]);
  const rows = useMemo(() => {
    if (!view || caseView === "drafts") return [];
    return view.rows.filter((r) => inCaseView(r, caseView, now) && (!tagFilter || hasTag(r.annotation.tags, tagFilter)) && caseMatches(r, query));
  }, [view, query, tagFilter, caseView, now]);
  const board = useMemo(() => boardColumns(rows, caseSort), [rows, caseSort]);
  useEffect(() => {
    if (view && tagFilter && !tags.some((t) => tagKey(t.tag) === tagFilter)) setTagFilter("");
  }, [view, tagFilter, tags]);
  // Keep j/k and the next/previous buttons in board order.
  const order = useMemo(() => {
    if (!view) return [] as string[];
    const outsideFilter = currentCase && !rows.some((r) => r.reportNumber === currentCase);
    const visibleBoard = outsideFilter ? boardColumns(view.rows, caseSort) : board;
    return [...visibleBoard.columns.flatMap((c) => c.rows), ...visibleBoard.offBoard, ...visibleBoard.closed].map((r) => r.reportNumber);
  }, [view, rows, board, caseSort, currentCase]);

  useEffect(() => {
    const clockTimer = setInterval(() => setNow(Date.now()), 30_000);
    const onHash = () => {
      const r = parseHash();
      setRoute(r);
      if (r.page === "draft" && r.id === adopted.current) return; // first save of a new report: same editor, no reload
      adopted.current = null;
      setEditorKey(`e${Date.now()}`);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      clearInterval(clockTimer);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  // Opening a case marks its changes seen (locally only); the case page keeps
  // marking what was new at the moment it opened.
  useEffect(() => {
    if (!currentCase) return setPinned(new Set());
    setPinned(new Set((view?.events ?? []).filter((e) => e.reportNumber === currentCase && isUnseen(e)).map((e) => e.key)));
    void send({ type: "seen:mark", reportNumber: currentCase });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- capture once per opened case
  }, [currentCase, view === null]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "/" && !typing && route.page === "cases") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        if (typing) el!.blur();
        else if (route.page === "case") go("cases");
      } else if (!typing && currentCase && (e.key === "j" || e.key === "k" || e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        const i = order.indexOf(currentCase);
        const next = e.key === "j" || e.key === "ArrowRight" ? order[i + 1] : order[i - 1];
        if (next) openCase(next);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [route, currentCase, order, go, openCase]);

  const readWarning = readFailed && (
    <div class="banner banner--warn" role="alert">
      <span>Couldn’t read the latest dashboard data from this browser.</span>
      <button type="button" class="btn" onClick={reload}>Retry</button>
    </div>
  );
  if (!view) return readWarning || <div class="loading">Loading…</div>;

  const st = view.state;
  const filtered = !!(query.trim() || tagFilter || caseView !== "all");
  const draftOnly = caseView === "drafts";
  const localDraft = route.page === "cases" ? unsavedNewTitle() : null;
  const draftCount = view.drafts.length + Number(localDraft !== null);
  const draftTerms = query.trim().toLocaleLowerCase().split(/\s+/);
  const matchesDraft = (text: string) => draftTerms.every((term) => text.toLocaleLowerCase().includes(term));
  const drafts = view.drafts.filter((d) => matchesDraft(`${d.title || "Untitled draft"} ${d.reportNumber ?? ""}`));
  const unsaved = localDraft !== null && matchesDraft(localDraft || "Untitled report") ? localDraft : null;
  const shownDrafts = drafts.length + Number(unsaved !== null);
  const caseRow = currentCase ? (view.rows.find((r) => r.reportNumber === currentCase) ?? null) : null;
  const idx = currentCase ? order.indexOf(currentCase) : -1;

  return (
    <div class="app">
      <Header
        state={st}
        page={route.page}
        onPage={(p) => go(p)}
        onHome={() => {
          setQuery("");
          setTagFilter("");
          if (route.page === "cases") window.scrollTo(0, 0);
          else go("cases");
        }}
        unseen={view.unseen}
        recognitionTotals={view.rows.length ? view : undefined}
        query={query}
        onQuery={setQuery}
        searchRef={searchRef}
        onSync={async () => {
          if (st.auth !== "ok" || !(await send({ type: "sync:now", full: true }))) reload();
        }}
        onExport={() => setExporting(true)}
        onNew={() => go("new")}
      />

      <ReleaseNotice update={releaseUpdate} />
      <Announcements load={portalSettings} />

      {readWarning}
      {st.auth === "unavailable" ? (
        <div class="banner banner--warn" role="status">
          <span>Dashboard status unavailable. The background worker didn’t respond. If this continues, reload this tab.</span>
          <button type="button" class="btn" onClick={reload}>Retry</button>
        </div>
      ) : st.missingSites?.length ? (
        <div class="banner banner--warn" role="status">
          <span>Site access is blocked for {st.missingSites.join(", ")}. Allow access in the extension settings, then reload the portal tab.</span>
          <button type="button" class="btn" onClick={reload}>Check again</button>
        </div>
      ) : st.auth === "signed_out" && (
        <div class="banner banner--warn" role="status">
          <span>{st.lastError?.startsWith("signed out: token endpoint")
            ? "MSRC couldn’t renew your sign-in. Sign in again on the portal."
            : "No MSRC sign-in detected. If you’re already signed in, reload the reports page in this browser profile."}</span>
          <a class="btn btn--primary" href={PORTAL_REPORTS} target="_blank" rel="noopener">
            Sign in on the portal
          </a>
        </div>
      )}
      {st.auth === "relogin" && (
        <div class="banner" role="status">
          Renewing your MSRC session in the background…
        </div>
      )}
      {portalReadFeedback && (
        <div class={`banner${portalReadFeedback.error ? " banner--warn" : ""}`} role={portalReadFeedback.error ? "alert" : "status"}>
          <span>{portalReadFeedback.text}</span>
          {portalReadFeedback.error && <button type="button" class="btn" onClick={() => void clearPortalNotifications()} disabled={clearingPortalRead}>Retry</button>}
          <button type="button" class="link" onClick={() => setPortalReadFeedback(null)}>Dismiss</button>
        </div>
      )}

      {route.page === "new" || route.page === "draft" ? (
        <ReportEditor
          key={editorKey}
          id={route.page === "draft" ? route.id : null}
          cases={view.rows.map((r) => ({ reportNumber: r.reportNumber, title: r.title }))}
          onCreated={(id) => {
            adopted.current = id;
            location.replace(`#draft=${id}`);
          }}
          onLeave={() => go("cases")}
          onOpenCase={openCase}
        />
      ) : route.page === "profile" ? (
        <ProfilePage appearance={appearance} update={releaseUpdate} />
      ) : route.page === "internals" ? (
        <InternalsPage loadSettings={portalSettings} loadInternals={portalInternals} />
      ) : view.rows.length === 0 && !st.baselineDone ? (
        <main class="first-run">
          {st.auth !== "ok" || st.missingSites?.length ? (
            <p>No submissions have been synced yet.</p>
          ) : st.lastError && !st.syncing ? (
            <p>Couldn’t load your submissions. Use Sync now to try again.</p>
          ) : (
            <>
              <p>Loading your submissions for the first time.</p>
              {st.progress ? <Progress p={st.progress} big /> : <p class="muted">Starting…</p>}
            </>
          )}
        </main>
      ) : route.page === "cases" ? (
        <main class="cases-page">
          <header class="boardbar">
            <div class="boardbar__heading">
              <h1>Cases</h1>
              <span class="boardbar__count" aria-live="polite">
                {draftOnly ? `${shownDrafts} of ${draftCount} drafts` : filtered ? `${rows.length} of ${view.rows.length} cases` : `${rows.length} total`}
              </span>
            </div>
            <div class="boardbar__controls">
              {rows.some((r) => r.closed) && (
                <button type="button" class="btn boardbar__closed" onClick={focusClosedCases}>
                  Closed cases <CaseIcon name="down" />
                </button>
              )}
              <label class="sr-only" for="case-view">Show cases</label>
              <select id="case-view" class="input" title="Show cases" value={caseView} onChange={(e) => {
                const next = e.currentTarget.value as typeof caseView;
                if (next === "drafts") setTagFilter("");
                setCaseView(next);
              }}>
                <option value="all">All cases</option>
                <option value="attention">Needs attention ({viewCounts.attention})</option>
                <option value="recent">Updated in 7 days ({viewCounts.recent})</option>
                <option value="active">Active ({viewCounts.active})</option>
                <optgroup label="Messages">
                  <option value="unread">Portal unread ({viewCounts.unread})</option>
                  <option value="flagged">Flagged ({viewCounts.flagged})</option>
                </optgroup>
                <optgroup label="Report stage">
                  <option value="drafts">Drafts ({draftCount})</option>
                  <option value="pending">Pending ({viewCounts.pending})</option>
                  <option value="reviewing">Reviewing ({viewCounts.reviewing})</option>
                  <option value="developing">Developing ({viewCounts.developing})</option>
                  <option value="closed">Closed ({viewCounts.closed})</option>
                </optgroup>
              </select>
              <label class="sr-only" for="case-tag-filter">Filter cases by tag</label>
              <select id="case-tag-filter" class="input" title="Filter cases by tag" disabled={draftOnly} value={tagFilter} onChange={(e) => setTagFilter((e.target as HTMLSelectElement).value)}>
                <option value="">All tags</option>
                {tags.map(({ tag, count }) => <option key={tagKey(tag)} value={tagKey(tag)}>{tag} ({count})</option>)}
              </select>
              <label class="sr-only" for="case-sort">Sort cases</label>
              <select id="case-sort" class="input" title="Sort cases" disabled={draftOnly} value={caseSort} onChange={(e) => setCaseSort((e.target as HTMLSelectElement).value as CaseSort)}>
                <option value="recent">Latest activity</option>
                <option value="modified">Last modified in portal</option>
                <option value="created">Newest submission</option>
                <option value="points">Most points</option>
                <option value="tag">Tag A–Z</option>
                <option value="title">Title A–Z</option>
              </select>
              {(tagFilter || query || caseView !== "all") && <button class="link" onClick={() => { setTagFilter(""); setQuery(""); setCaseView("all"); }}>Clear</button>}
            </div>
          </header>
          {!filtered && <SinceStrip events={view.events} rows={view.rows} stageCount={board.columns.length} onMarkSeen={() => void send({ type: "seen:mark" })} />}
          {!filtered && <PublicCveStrip unlinked={view.publicUnlinked} dismissed={view.publicDismissed} rows={view.rows} onOpen={openCase} />}
          {(draftOnly || (caseView === "all" && !tagFilter)) && <Drafts drafts={drafts} unsavedNew={unsaved} onOpenDraft={(id) => go(`draft=${id}`)} onNew={() => go("new")} />}
          {draftOnly && !shownDrafts && <p class="empty">No matching drafts.</p>}
          {!draftOnly && <Board board={board} onOpen={openCase} searching={filtered} />}
        </main>
      ) : route.page === "case" ? (
        caseRow ? (
          <main class="case-page">
            <nav class="casebar" aria-label="Case navigation">
              <button class="link" onClick={() => go("cases")}>
                <CaseIcon name="back" /> All cases
              </button>
              <span class="top__grow" />
              <span class="muted">
                {idx + 1} of {order.length}
              </span>
              <button class="btn btn--icon" disabled={idx <= 0} onClick={() => openCase(order[idx - 1]!)} title="Previous case (k)" aria-label="Previous case">
                <CaseIcon name="previous" />
              </button>
              <button class="btn btn--icon" disabled={idx >= order.length - 1} onClick={() => openCase(order[idx + 1]!)} title="Next case (j)" aria-label="Next case">
                <CaseIcon name="next" />
              </button>
            </nav>
            <CasePanel key={caseRow.reportNumber} row={caseRow} view={{ ...view, events: pinUnseen(view.events, pinned) }} onAnnotationChange={reload} onSelectTag={(tag) => { setTagFilter(tagKey(tag)); setQuery(""); go("cases"); }} />
          </main>
        ) : (
          <main class="page">
            <p class="empty">That case isn't in your list.</p>
          </main>
        )
      ) : route.page === "activity" ? (
        <ActivityPage view={view} onMarkSeen={() => void send({ type: "seen:mark" })} onClearPortal={() => void clearPortalNotifications()} clearingPortalRead={clearingPortalRead} />
      ) : route.page === "recognition" ? (
        <RecognitionPage view={view} lists={route.lists} />
      ) : null}

      {exporting && <ExportDialog view={view} onClose={() => setExporting(false)} />}
    </div>
  );
}
