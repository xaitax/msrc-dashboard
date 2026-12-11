import { useEffect, useRef, useState } from "preact/hooks";
import type { Edition } from "../../core/recognition";
import { CaseIcon } from "./CaseIcon";

export interface RecognitionLocation {
  edition: string | null;
  match: boolean;
}

function listUrl(edition: Edition, match = false): string {
  const params = new URLSearchParams({ edition: edition.id });
  if (match) params.set("match", "1");
  return "#recognition/lists?" + params;
}

export function PublishedNameMatches({ editions, name }: { editions: Edition[]; name: string }) {
  const list = <ul class="recognition-matches">
    {editions.map(edition => {
      const rows = edition.nameMatch!.rows;
      const label = rows.length > 1 ? rows.length.toLocaleString() + " matching entries"
        : edition.mention ? "Honourable mention" : "#" + rows[0]!.rank + " of " + edition.rows.length.toLocaleString();
      return <li key={edition.id}><a href={listUrl(edition, true)}>
        <span class={"recognition-medal" + (edition.mention ? " recognition-medal--mention" : "")}><CaseIcon name="recognition" /></span>
        <span><strong>{label}</strong>
          <small>{[edition.title, edition.period].filter(Boolean).join(" · ")}</small></span>
        <CaseIcon name="next" />
      </a></li>;
    })}
  </ul>;
  if (/\s/u.test(name.trim()) || /^@\S+$/u.test(name.trim())) return list;
  return <details class="recognition-disclosure" key={name}>
    <summary>Show {editions.length.toLocaleString()} matching {editions.length === 1 ? "edition" : "editions"}</summary>
    {list}
  </details>;
}

const PAGE_SIZE = 40;
const METRICS = ["points", "accuracy", "impact", "volume"] as const;

function PublicTable({ edition, jumpToMatch }: { edition: Edition; jumpToMatch: boolean }) {
  const match = edition.nameMatch;
  const single = match?.rows.length === 1 ? match.rows[0] : undefined;
  const group = jumpToMatch && match && match.rows.length > 1 ? match : undefined;
  const [search, setSearch] = useState(group?.name ?? "");
  const [chosenPage, setPage] = useState<number | null>(null);
  const matchPage = jumpToMatch && single ? Math.floor(edition.rows.indexOf(single) / PAGE_SIZE) : 0;
  const matchRef = useRef<HTMLTableRowElement>(null);
  const query = search.trim().toLocaleLowerCase();
  const rows = group && search === group.name ? group.rows
    : query ? edition.rows.filter(row => row.displayName.toLocaleLowerCase().includes(query)) : edition.rows;
  const current = Math.min(chosenPage ?? matchPage, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const start = current * PAGE_SIZE;
  const metrics = METRICS.filter(metric => edition.rows.some(row => row[metric] != null));
  const dateSpan = edition.fiscalEdition ? `Jul ${edition.year - 1} – Jun ${edition.year}` : "";
  useEffect(() => {
    if (jumpToMatch && chosenPage === null && matchRef.current) {
      matchRef.current.focus({ preventScroll: true });
      matchRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [jumpToMatch, chosenPage, single]);
  return <>
    <div class="recognition-list-heading">
      <div><h2 id="edition-title">{edition.title}</h2><small>{[edition.period, dateSpan, edition.rows.length.toLocaleString() + " listed"].filter(Boolean).join(" · ")}</small></div>
      <input type="search" class="input input--sm" aria-label="Find a researcher" placeholder="Find a researcher" value={search}
        onInput={event => { setSearch(event.currentTarget.value); setPage(0); }} />
    </div>
    {match && <p class="recognition-name">Entries labelled <strong>Name match</strong> share your preferred recognition name “{match.name}”. The list has no account IDs.</p>}
    <div class="recognition-scroll" role="region" aria-labelledby="edition-title" tabIndex={0}>
      <table class="recognition-table"><thead><tr>
        {!edition.mention && <th scope="col">Rank</th>}<th scope="col">Researcher</th>
        {metrics.map(metric => <th scope="col" key={metric} class="recognition-number">{metric[0]!.toUpperCase() + metric.slice(1)}</th>)}
      </tr></thead><tbody>
        {rows.slice(start, start + PAGE_SIZE).map((r, i) => (
          <tr key={start + i} class={match?.rows.includes(r) ? "recognition-match" : undefined}
            ref={r === single ? matchRef : undefined} tabIndex={r === single ? -1 : undefined}>
            {!edition.mention && <td>{r.rank != null ? "#" + r.rank : "—"}</td>}
            <th scope="row">{r.displayName}{match?.rows.includes(r) && <span class="recognition-match-label">Name match</span>}</th>
            {metrics.map(metric => <td class="recognition-number" key={metric}>{r[metric] ?? "—"}</td>)}
          </tr>
        ))}
      </tbody></table>
    </div>
    {!rows.length && <p class="recognition-note">{query ? "No names match this search." : "No entries in this edition."}</p>}
    {rows.length > 0 && <div class="recognition-list-footer">
      <span aria-live="polite">{start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} of {rows.length.toLocaleString()}</span>
      {rows.length > PAGE_SIZE && <div class="recognition-pager">
        <button class="btn btn--icon" disabled={current === 0} aria-label="Previous page" onClick={() => setPage(current - 1)}><CaseIcon name="previous" /></button>
        <button class="btn btn--icon" disabled={start + PAGE_SIZE >= rows.length} aria-label="Next page" onClick={() => setPage(current + 1)}><CaseIcon name="next" /></button>
      </div>}
    </div>}
  </>;
}

export function PublishedLists({ editions, location }: { editions: Edition[]; location: RecognitionLocation }) {
  const selected = editions.find(e => e.id === location.edition);
  const edition = selected ?? editions.find(e => e.category === "Bounty leaderboards" && e.title === "Most Valuable Researchers") ?? editions[0];
  if (!edition) return null;
  const inYear = editions.filter(e => e.year === edition.year);
  const years = Array.from(new Set(editions.map(e => e.year)));
  return <section class="recognition-panel">
    {location.edition && !selected && <p class="recognition-note">The linked edition is unavailable. Choose a published list below.</p>}
    <div class="recognition-pickers">
      <label>Year<select value={edition.year} onChange={event => {
        const first = editions.find(e => e.year === Number(event.currentTarget.value));
        if (first) window.location.hash = listUrl(first);
      }}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      <label>Publication<select value={edition.id} onChange={event => {
        const target = inYear.find(e => e.id === event.currentTarget.value);
        if (target) window.location.hash = listUrl(target);
      }}>
        {Array.from(new Set(inYear.map(e => e.category))).map(category => <optgroup key={category} label={category}>
          {inYear.filter(e => e.category === category).map(e => <option key={e.id} value={e.id}>{[e.period, e.title].filter(Boolean).join(" · ")}</option>)}
        </optgroup>)}
      </select></label>
    </div>
    <PublicTable key={edition.id + (location.match ? "/match" : "")} edition={edition} jumpToMatch={location.match && !!selected} />
  </section>;
}
