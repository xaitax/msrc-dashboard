// Small derivations shared by the service worker, the dashboard and the export.
import type { CaseRecord, ChangeEvent } from "../shared/types";
import { decodeEntities } from "./text";

/** Report statuses seen in the portal bundle: NEW, REVIEW_REPRO, DEVELOP, PRE_RELEASE,
 *  COMPLETE (+ _DUPLICATE/_RESOLVED/_NA variants), CLOSED, DRAFT, SUBMITTED. */
export function isClosed(status: string | null | undefined): boolean {
  return status === "CLOSED" || (typeof status === "string" && status.startsWith("COMPLETE"));
}

/** MSRC's case pipeline, in order: status prefix, style key, label. */
export const PIPELINE = [
  { prefix: "NEW", key: "new", label: "New" },
  { prefix: "REVIEW_REPRO", key: "review", label: "Review / Repro" },
  { prefix: "DEVELOP", key: "develop", label: "Develop" },
  { prefix: "PRE_RELEASE", key: "prerelease", label: "Pre-release" },
  { prefix: "COMPLETE", key: "complete", label: "Complete" },
] as const;
export type StageKey = (typeof PIPELINE)[number]["key"];

const STATUS_LABELS: [string, string][] = [...PIPELINE.map((s): [string, string] => [s.prefix, s.label]), ["SUBMITTED", "Submitted"], ["DRAFT", "Draft"]];
const REASONS: Record<string, string> = { NA: "N/A" };

const MINOR_WORDS = new Set(["of", "and", "or", "to", "the", "a", "an", "in", "on", "for", "by", "with"]);

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && MINOR_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function humanizeEnum(v: string | null | undefined): string {
  if (!v) return "";
  for (const [prefix, label] of STATUS_LABELS) {
    if (v === prefix) return label;
    if (v.startsWith(prefix + "_")) {
      const rest = v.slice(prefix.length + 1);
      return `${label} · ${REASONS[rest] ?? titleCase(rest)}`;
    }
  }
  return titleCase(v);
}

export const MSRC_SENDER = "MSRC";

/** The portal uses the list summary when a report has no title. */
export function caseTitle(c: CaseRecord): string {
  for (const value of [c.detail?.["title"], c.list.title, c.list.raw["summary"]]) {
    if (typeof value !== "string") continue;
    const title = decodeEntities(value).trim();
    if (title) return title;
  }
  return "Untitled report";
}

/** The portal list can move before the details, including clearing a request for information. */
export const caseStatus = (c: CaseRecord): string | null => c.list.status ?? (c.detail?.["status"] as string | null | undefined) ?? null;
export const caseStatusReason = (c: CaseRecord): string | null => Object.hasOwn(c.list.raw, "statusReason")
  ? c.list.statusReason : c.list.statusReason ?? (c.detail?.["statusReason"] as string | null | undefined) ?? null;

/** The name researchers use for a case: its MSRC ticket number, else the VULN id. */
export const caseLabel = (c: { ticketNumber: string | null; reportNumber: string }): string => c.ticketNumber || c.reportNumber;

/** An MSRC template mail (status updates and the like), not a person writing. */
export function isAutomatic(m: { raw: Record<string, unknown> }): boolean {
  const topics = m.raw["topicList"];
  return Array.isArray(topics) && topics.includes("AutoNotification");
}

/** The portal's names for message topics. "AutoNotification" is left out: it
 *  marks a template mail, which `isAutomatic` already reports. */
const TOPIC_LABELS: Record<string, string> = {
  Assessment: "Assessment",
  CaseStatus: "Case status",
  Release: "Release",
  Bounty: "Bounty",
  Other: "Other",
  EmailCommunication: "Email communication",
};

/** A message's topics, as the portal labels them. */
export function messageTopics(m: { raw: Record<string, unknown> }): string[] {
  const topics = m.raw["topicList"];
  if (!Array.isArray(topics)) return [];
  return [...new Set(topics.filter((t): t is string => typeof t === "string" && t !== "AutoNotification").map((t) => TOPIC_LABELS[t] ?? t.replace(/([a-z])([A-Z])/g, "$1 $2")))];
}

/** MSRC's satisfaction survey for a case, while it is open. Only an https
 *  address on a Microsoft host counts. */
export function feedbackUrl(c: { list: { raw: Record<string, unknown> }; detail?: Record<string, unknown> | null }): string | null {
  // The list can remove or expire a survey before the next detail refresh.
  const link = Object.hasOwn(c.list.raw, "csatSurveyLink") ? c.list.raw["csatSurveyLink"] : c.detail?.["csatSurveyLink"];
  if (!link || typeof link !== "object") return null;
  const { url, state } = link as { url?: unknown; state?: unknown };
  if (typeof state !== "string" || state.toLowerCase() !== "active" || typeof url !== "string") return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)microsoft\.com$/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** A change the researcher hasn't seen and didn't make. */
export const isUnseen = (e: Pick<ChangeEvent, "seen" | "own">): boolean => !e.seen && !e.own;
