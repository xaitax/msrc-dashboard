// View helpers for the latest changes and pipeline board columns.
import type { ChangeEvent } from "../shared/types";
import { byRecency, casePreviewOrder, type CaseRow } from "./data";
import { isUnseen, PIPELINE, type StageKey } from "../core/derive";
import { compareTagNames, sortedTags } from "../core/annotations";

interface StripEntry {
  event: ChangeEvent;
  unseen: boolean;
}

export interface Strip {
  entries: StripEntry[];
  total: number; // unseen changes overall
}

/** One preview per case, ordered by the latest event's actual time. */
export function sinceStrip(events: ChangeEvent[]): Strip {
  const entries = new Map<ChangeEvent["reportNumber"], StripEntry>();
  const recent = events.filter((event) => Number.isFinite(Date.parse(event.occurredAt))).sort(casePreviewOrder);
  for (const event of recent) {
    const unseen = isUnseen(event);
    const entry = entries.get(event.reportNumber);
    if (entry) entry.unseen ||= unseen;
    else entries.set(event.reportNumber, { event, unseen });
  }
  return { entries: [...entries.values()], total: events.filter(isUnseen).length };
}

export interface Column {
  key: Exclude<StageKey, "complete">;
  label: string;
  rows: CaseRow[];
}

export type CaseView = "all" | "attention" | "recent" | "active" | "unread" | "flagged" | "pending" | "reviewing" | "developing" | "closed";
export const RECENT_DAYS = 7;

/** Portal message indicators are independent of the dashboard's local seen state. */
export function portalUnread(r: CaseRow): number {
  const count = r.record.list.unreadMessageCount ?? r.record.detail?.unreadMessageCount;
  return typeof count === "number" && Number.isSafeInteger(count) && count > 0 ? count : 0;
}

export function portalFlagged(r: CaseRow): boolean {
  return (r.record.list.raw.isFlagged ?? r.record.detail?.isFlagged) === true;
}

/** The portal's rules: "Needs attention" = MSRC asked for information;
 *  "Recently updated" = portal activity in the last 7 days; "Active" = open. */
export function inCaseView(r: CaseRow, view: CaseView, now: number): boolean {
  if (view === "attention") return r.actionNeeded;
  if (view === "recent") return Date.parse(r.record.list.lastActivityOn ?? "") >= now - RECENT_DAYS * 86_400_000;
  if (view === "active") return !r.closed && r.status !== "DRAFT";
  if (view === "unread") return portalUnread(r) > 0;
  if (view === "flagged") return portalFlagged(r);
  if (view === "pending") return r.stage.index === 0 || r.status === "UNKNOWN";
  if (view === "reviewing") return r.stage.index === 1;
  if (view === "developing") return r.stage.index === 2 || r.stage.index === 3;
  if (view === "closed") return r.closed;
  return true;
}

export function caseViewCounts(rows: CaseRow[], now: number): Record<Exclude<CaseView, "all">, number> {
  const n = (view: CaseView) => rows.filter((r) => inCaseView(r, view, now)).length;
  return {
    attention: n("attention"), recent: n("recent"), active: n("active"), unread: n("unread"), flagged: n("flagged"),
    pending: n("pending"), reviewing: n("reviewing"), developing: n("developing"), closed: n("closed"),
  };
}

export type CaseSort = "recent" | "tag" | "title" | "modified" | "created" | "points";

export function compareCases(a: CaseRow, b: CaseRow, sort: CaseSort): number {
  if (sort === "points") return (b.points ?? -1) - (a.points ?? -1) || byRecency(a, b);
  if (sort === "modified" || sort === "created") {
    const field = sort === "modified" ? "lastActivityOn" : "createdOn";
    return (Date.parse(b.record.list[field] ?? "") || 0) - (Date.parse(a.record.list[field] ?? "") || 0) || byRecency(a, b);
  }
  if (sort === "title") return compareTagNames(a.title, b.title) || byRecency(a, b);
  if (sort === "tag") {
    const firstA = sortedTags(a.annotation.tags)[0];
    const firstB = sortedTags(b.annotation.tags)[0];
    if (!firstA) return firstB ? 1 : byRecency(a, b);
    if (!firstB) return -1;
    return compareTagNames(firstA, firstB) || byRecency(a, b);
  }
  return byRecency(a, b);
}

/** The open stages; Complete is folded away below the board. */
const COLS = PIPELINE.slice(0, 4).map((s, i) => [s.key as Column["key"], s.label, i] as const);

/** Open cases by stage (New only when it has cases), newest change first; closed apart. */
export function boardColumns(rows: CaseRow[], sort: CaseSort = "recent"): { columns: Column[]; closed: CaseRow[]; offBoard: CaseRow[] } {
  const open = rows.filter((r) => !r.closed);
  const columns = COLS.map(([key, label, i]) => ({ key, label, rows: open.filter((r) => r.stage.index === i).sort((a, b) => compareCases(a, b, sort)) })).filter(
    (c) => c.key !== "new" || c.rows.length > 0,
  );
  return {
    columns,
    closed: rows.filter((r) => r.closed).sort((a, b) => compareCases(a, b, sort)),
    offBoard: open.filter((r) => r.stage.index < 0).sort((a, b) => compareCases(a, b, sort)), // drafts / unknown statuses
  };
}
