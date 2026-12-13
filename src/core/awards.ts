// Bounty awards. MSRC has no totals anywhere (not in /me, not in the portal):
// the only data is per case, `bounty {amount, program, status}`. Labels follow
// the portal's own names (SubmitButton chunk), with an en dash.
import type { CaseRecord, RawObject, VulnId } from "../shared/types";
import { caseTitle, humanizeEnum } from "./derive";

export const BOUNTY_LABEL: Record<string, string> = {
  NONE: "None",
  PENDING_REVIEW: "Pending Review",
  AWARD_PENDING_REVIEWED: "Award Pending – Reviewed",
  AWARDED_REVIEWED: "Awarded – Reviewed",
  PAYMENT_INFO_NEEDED_REVIEWED: "Payment info needed – Reviewed",
  AWARDED_CLOSED: "Awarded – Closed",
  OUT_OF_SCOPE_REVIEWED: "Out of Scope – Reviewed",
  OUT_OF_SCOPE_CLOSED: "Out of Scope – Closed",
};

export function bountyLabel(status: string | null | undefined): string {
  if (!status) return "";
  return BOUNTY_LABEL[status] ?? humanizeEnum(status);
}

export function formatUsd(n: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
}

/** These are the portal's award workflow states. Amounts can arrive later. */
const AWARDED = new Set(["AWARD_PENDING_REVIEWED", "AWARDED_REVIEWED", "PAYMENT_INFO_NEEDED_REVIEWED", "AWARDED_CLOSED"]);
const PAYMENT_ACTION = new Set(["AWARD_PENDING_REVIEWED", "PAYMENT_INFO_NEEDED_REVIEWED"]);
const CLOSED = "AWARDED_CLOSED";
const UNDER_REVIEW = "PENDING_REVIEW";

export interface AwardRow {
  reportNumber: VulnId;
  ticketNumber: string | null;
  title: string;
  amount: number | null;
  program: string | null;
  status: string;
}

export interface AwardSummary {
  /** Sum of the amounts MSRC supplied in each award workflow state. */
  total: number;
  closed: number;
  open: number;
  missingAmounts: number;
  missingDetails: number;
  awarded: AwardRow[]; // largest first, then newest
  underReview: AwardRow[]; // newest first
  needsAttention: AwardRow[];
}

type Dated = AwardRow & { at: number };

export function pointsOf(c: CaseRecord): number | null {
  for (const value of [c.list.raw["casePoint"], c.detail?.["casePoint"]]) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

/** The list can move first. Only show an amount from the same award state. */
export function caseBounty(c: CaseRecord): Pick<AwardRow, "status" | "amount" | "program"> | null {
  const b = c.detail?.["bounty"] as RawObject | null | undefined;
  const detailStatus = typeof b?.["status"] === "string" ? b["status"] : null;
  const status = c.list.bountyStatus ?? detailStatus;
  if (!status) return null;
  const value = detailStatus === status ? b?.["amount"] : null;
  const amount = typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  const program = typeof b?.["program"] === "string" && b["program"] ? b["program"] : null;
  return { status, amount, program };
}

export function awardSummary(cases: CaseRecord[]): AwardSummary {
  const awarded: Dated[] = [];
  const underReview: Dated[] = [];
  let missingDetails = 0;
  for (const c of cases) {
    if (!c.detail || !Object.hasOwn(c.detail, "bounty")) missingDetails++;
    const bounty = caseBounty(c);
    if (!bounty || (!AWARDED.has(bounty.status) && bounty.status !== UNDER_REVIEW)) continue;
    const row: Dated = {
      reportNumber: c.reportNumber,
      ticketNumber: c.list.ticketNumber,
      title: caseTitle(c),
      ...bounty,
      at: Date.parse(c.list.createdOn ?? "") || 0,
    };
    if (row.status === UNDER_REVIEW) underReview.push(row);
    else awarded.push(row);
  }
  awarded.sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1) || b.at - a.at);
  underReview.sort((a, b) => b.at - a.at);
  const strip = ({ at: _at, ...r }: Dated): AwardRow => r;
  const awardRows = awarded.map(strip);
  const closed = awardRows.reduce((sum, row) => sum + (row.status === CLOSED ? row.amount ?? 0 : 0), 0);
  const open = awardRows.reduce((sum, row) => sum + (row.status !== CLOSED ? row.amount ?? 0 : 0), 0);
  return {
    total: closed + open,
    closed,
    open,
    missingAmounts: awardRows.filter((r) => r.amount === null).length,
    missingDetails,
    awarded: awardRows,
    underReview: underReview.map(strip),
    needsAttention: awardRows.filter((r) => PAYMENT_ACTION.has(r.status)),
  };
}

const PAYOUT_LABEL: Record<string, string> = {
  Intigriti: "Intigriti",
  Bugcrowd: "Bugcrowd",
  HackerOne: "HackerOne",
  MicrosoftPaymentCentral: "Microsoft Payment Central",
};

/** The profile's preferred payout provider by name. The payout e-mail
 *  (`paymentId`) and the ids never leave this function. */
export function payoutProvider(me: RawObject, providers: RawObject[]): string | null {
  const id = me["preferredPaymentProviderId"];
  if (typeof id !== "string" || !id) return null;
  const proc = providers.find((x) => x["id"] === id)?.["paymentProcessor"];
  if (typeof proc !== "string" || !proc) return null;
  return PAYOUT_LABEL[proc] ?? (/^[A-Za-z]+$/.test(proc) ? proc : null);
}
