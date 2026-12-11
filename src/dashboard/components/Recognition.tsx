import { useMemo, useRef, useState } from "preact/hooks";
import type { Extras } from "../../background/extras";
import { publicEditions } from "../../core/recognition";
import { bountyLabel, formatUsd, type AwardRow } from "../../core/awards";
import { MSRC_ORIGIN } from "../../shared/urls";
import type { ViewModel } from "../data";
import { caseLabel, when } from "../format";
import { CaseIcon } from "./CaseIcon";
import { PublishedNameMatches, PublishedLists, type RecognitionLocation } from "./RecognitionLists";

export type { RecognitionLocation } from "./RecognitionLists";
type Filter = "all" | "awarded" | "review" | "attention";
type Props = { view: ViewModel; lists?: RecognitionLocation; extras: Extras | null; busy: boolean; refresh: () => void };

const caseCount = (count: number) => count.toLocaleString() + (count === 1 ? " case" : " cases");

function Checked({ extras, busy, refresh }: Pick<Props, "extras" | "busy" | "refresh">) {
  const rec = extras?.recognition;
  const checked = rec && (rec.checkedAt ?? extras?.fetchedAt);
  return <footer class="recognition-checked">
    <div><span role="status">{busy ? "Checking public lists…" : checked ? "Public lists checked " + when(new Date(checked).toISOString()) : "Public lists have not been fully checked."}</span>
      <button class="link" disabled={busy} onClick={refresh}>Refresh</button></div>
    {extras?.error && <span>{extras.error}</span>}
  </footer>;
}

function CasesTable({ rows, filter, onFilter, filterRef, canConclude }: {
  rows: AwardRow[]; filter: Filter; onFilter: (value: Filter) => void;
  filterRef: { current: HTMLSelectElement | null }; canConclude: boolean;
}) {
  return <section class="recognition-panel recognition-ledger" aria-labelledby="award-list-title">
    <header class="recognition-list-heading"><h2 id="award-list-title">Case awards</h2>
      <select ref={filterRef} value={filter} aria-label="Filter case awards" onChange={e => onFilter(e.currentTarget.value as Filter)}>
        <option value="all">Awards and reviews</option><option value="awarded">Recorded awards</option>
        <option value="review">Under review</option><option value="attention">Needs attention</option>
      </select></header>
    {filter === "attention" && rows.length > 0 && <p class="recognition-note"><a href={MSRC_ORIGIN + "/profile"} target="_blank" rel="noopener noreferrer">Review payment details in your MSRC profile <CaseIcon name="external" /></a></p>}
    {rows.length ? <div class="recognition-case-wrap"><table class="recognition-table recognition-case-table" aria-labelledby="award-list-title">
      <thead><tr><th scope="col">Case / program</th><th scope="col">Bounty status</th><th scope="col" class="recognition-number">Award</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.reportNumber}>
        <th scope="row"><a class="recognition-case-link" href={"#case=" + row.reportNumber} title={row.title}>{caseLabel(row)}</a>
          <small class="recognition-program">{row.program ?? row.title}</small></th>
        <td class="recognition-status"><span data-state={row.status}>{bountyLabel(row.status)}</span></td>
        <td class="recognition-number">{row.amount == null ? <small>{row.status === "PENDING_REVIEW" ? "Pending" : "Amount unavailable"}</small> : formatUsd(row.amount)}</td>
      </tr>)}</tbody></table></div>
      : <p class="recognition-note">{canConclude ? "No cases in this view." : "No matching awards in the available case data."}</p>}
    {rows.length > 0 && <footer class="recognition-list-footer">{caseCount(rows.length)} shown</footer>}
  </section>;
}

function awardAmount(rows: AwardRow[], total: number, caseDataMissing: boolean): string {
  if (rows.some(row => row.amount != null)) return formatUsd(total);
  return rows.length || caseDataMissing ? "Unavailable" : formatUsd(0);
}

function nameMatchStatus(extras: Extras | null, busy: boolean) {
  if (!extras?.recognition) return busy ? "Checking public lists…" : "Public lists are unavailable.";
  if (!extras.profile) return "Your recognition profile is unavailable.";
  if (extras.profile.recognitionPreference === "AnonymousForPublicRecognition") return "Your public recognition preference is anonymous.";
  if (extras.profile.publicName?.trim().toLowerCase() === "anonymous") return "Anonymous entries are excluded from name matching.";
  if (!extras.profile.publicName) return <>Choose a public recognition name in your <a href={MSRC_ORIGIN + "/profile"} target="_blank" rel="noopener noreferrer">MSRC profile</a> to match published entries.</>;
  return extras.recognition.unavailable?.length ? "No exact name matches in the available editions." : "No exact name matches in the checked editions.";
}

export function Recognition({ view, lists, extras, busy, refresh }: Props) {
  const [pointsOpen, setPointsOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const filterRef = useRef<HTMLSelectElement>(null);
  const { awards, points } = view;
  const rec = extras?.recognition ?? null;
  const profile = extras?.profile;
  const preferredName = profile?.recognitionPreference === "PreferedNameForPublicRecognition" ? profile.publicName?.trim() ?? "" : "";
  const name = preferredName.toLowerCase() === "anonymous" ? "" : preferredName;
  const editions = useMemo(() => publicEditions(rec, name), [rec, name]);
  const matches = editions.filter(e => e.nameMatch);
  const scoring = useMemo(() => view.rows.filter(r => (r.points ?? 0) > 0).sort((a, b) => b.points! - a.points!), [view.rows]);
  const partialCases = !view.state.baselineDone || awards.missingDetails > 0;
  const unknownAllPoints = (view.rows.length === 0 && !view.state.baselineDone) || (points.missing > 0 && points.missing === view.rows.length);
  const hasIncompleteData = partialCases || awards.missingAmounts > 0 || points.missing > 0;
  const ledger = { all: [...awards.awarded, ...awards.underReview], awarded: awards.awarded, review: awards.underReview, attention: awards.needsAttention };
  const checked = <Checked extras={extras} busy={busy} refresh={refresh} />;
  return <main class="page recognition">
    <header class="recognition-head"><h1 class="page__title">Recognition</h1>
      <nav class="recognition-switch" aria-label="Recognition views">
        <a href="#recognition" aria-current={!lists ? "page" : undefined}>Overview</a>
        <a href="#recognition/lists" aria-current={lists ? "page" : undefined}>Published lists</a>
      </nav>
    </header>
    {lists ? <>
      {editions.length ? <PublishedLists editions={editions} location={lists} /> : <p class="recognition-note">{busy ? "Loading published lists…" : "Public lists are unavailable."}</p>}
      {checked}
    </> : <>
      <section class="recognition-summary" aria-label="Recognition totals" data-attention={awards.needsAttention.length > 0}>
        <div class="recognition-metric recognition-metric--awards">
          <span class="recognition-label"><CaseIcon name="award" />Recorded awards</span>
          <strong class="recognition-value">{awardAmount(awards.awarded, awards.total, partialCases)}</strong>
          <small>Across {caseCount(awards.awarded.length)} · All time</small>
        </div>
        <button class="recognition-metric recognition-metric--points" type="button" aria-expanded={pointsOpen} aria-controls="points-breakdown" onClick={() => setPointsOpen(!pointsOpen)}>
          <span class="recognition-label"><CaseIcon name="points" />Case points</span>
          <strong class="recognition-value">{unknownAllPoints ? "Unavailable" : <>{points.total.toLocaleString()} <span>pts</span></>}</strong>
          <small>Across {caseCount(points.cases)}</small><CaseIcon name="chevron" />
        </button>
        <div class="recognition-metric recognition-metric--review">
          <span class="recognition-label"><CaseIcon name="clock" />Under review</span>
          <strong class="recognition-value">{partialCases && !awards.underReview.length ? "—" : awards.underReview.length}</strong>
          <small>Bounty decisions pending</small>
        </div>
        {awards.needsAttention.length > 0 && <div class="recognition-metric">
          <span class="recognition-label"><CaseIcon name="flag" />Needs attention</span>
          <strong class="recognition-value">{awards.needsAttention.length}</strong>
          <button class="link" onClick={() => { setFilter("attention"); filterRef.current?.focus(); }}>Review payment details <CaseIcon name="next" /></button>
        </div>}
        <dl class="recognition-award-detail">
          <div><dt>Closed awards</dt><dd>{awardAmount(awards.awarded.filter(r => r.status === "AWARDED_CLOSED"), awards.closed, partialCases)}</dd></div>
          <div><dt>Open awards</dt><dd>{awardAmount(awards.awarded.filter(r => r.status !== "AWARDED_CLOSED"), awards.open, partialCases)}</dd></div>
          {extras?.profile?.payout && <div class="recognition-provider"><dt>Default payout provider</dt><dd>{extras.profile.payout}</dd></div>}
          {extras?.profile?.payoutStatus === "unavailable" && <div class="recognition-provider"><dt>Default payout provider</dt><dd>Unavailable</dd></div>}
        </dl>
        {hasIncompleteData && <p class="recognition-coverage" role="status">
          <strong>Partial case totals.</strong>{" "}
          {[
            !view.state.baselineDone && "Initial sync is incomplete.",
            awards.missingDetails > 0 && "Award details unavailable for " + caseCount(awards.missingDetails) + ".",
            awards.missingAmounts > 0 && "Award amount unavailable for " + caseCount(awards.missingAmounts) + ".",
            points.missing > 0 && "Points unavailable for " + caseCount(points.missing) + ".",
          ].filter(Boolean).join(" ")}
        </p>}
        {view.state.lastError && view.state.lastSyncAt && <p class="recognition-coverage">Latest case sync failed. Showing case totals last synced {when(new Date(view.state.lastSyncAt).toISOString())}.</p>}
        <section hidden={!pointsOpen} id="points-breakdown" class="recognition-points" aria-labelledby="points-title">
          <h2 id="points-title">Points by case</h2>
          {scoring.length ? <dl>{scoring.map(r => <div key={r.reportNumber}>
            <dt><a href={"#case=" + r.reportNumber} title={r.title}>{caseLabel(r)}</a></dt><dd>{r.points} pts</dd>
          </div>)}</dl> : <p class="recognition-note">No case points recorded in the available data.</p>}
        </section>
      </section>
      <div class="recognition-columns">
        <CasesTable rows={ledger[filter]} filter={filter} onFilter={setFilter} filterRef={filterRef} canConclude={!partialCases} />
        <section class="recognition-panel recognition-public" aria-labelledby="recognition-matches-title">
          <header class="recognition-list-heading"><h2 id="recognition-matches-title"><CaseIcon name="recognition" />Published name matches</h2></header>
          {name && <p class="recognition-name">Matching your preferred recognition name <strong>“{name}”</strong>. MSRC’s public lists omit account IDs, so another researcher can have the same name.</p>}
          {matches.length > 0 ? <PublishedNameMatches editions={matches} name={name} /> : <p class="recognition-note">{nameMatchStatus(extras, busy)}</p>}
          {checked}
        </section>
      </div>
    </>}
  </main>;
}
