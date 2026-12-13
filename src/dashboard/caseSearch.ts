import { bountyLabel, caseBounty } from "../core/awards";
import { humanizeEnum } from "../core/derive";
import { PRODUCT_LABEL } from "../core/reportForm";
import { caseMetadata } from "./caseMetadata";
import type { CaseRow } from "./data";

// Each dashboard refresh builds new rows. Reuse their formatted dates and
// labels across keystrokes, and release them when the view changes.
const searchText = new WeakMap<CaseRow, string>();
let localDate: Intl.DateTimeFormat | undefined;

function indexRow(r: CaseRow): string {
  const { list, detail } = r.record;
  const bounty = caseBounty(r.record)?.status;
  const { externalId, harm, harmLabel } = caseMetadata(r.record);
  const fields = [
    r.title, r.reportNumber, list.id, r.ticketNumber, externalId, harm, harmLabel,
    ...r.cves, ...r.annotation.tags, r.annotation.note, bounty, bountyLabel(bounty),
  ];
  if (r.points !== null) fields.push(String(r.points), "points", "pts");
  for (const value of [r.status, r.statusReason, list.status, list.statusReason,
    list.securityImpact, list.severity, detail?.securityImpact, detail?.severity]) {
    if (typeof value === "string") fields.push(value, humanizeEnum(value));
  }
  const addProduct = (product: unknown) => {
    if (typeof product === "string") fields.push(product, PRODUCT_LABEL[product] ?? humanizeEnum(product));
  };
  for (const source of [list.raw, detail]) {
    addProduct(source?.target);
    if (Array.isArray(source?.targetList)) {
      for (const item of source.targetList) {
        addProduct(item?.product);
        for (const value of [item?.productVersion, item?.componentName, item?.componentVersion]) {
          if (typeof value === "string") fields.push(value);
        }
      }
    }
  }
  for (const iso of [list.createdOn, list.lastActivityOn]) {
    if (!iso) continue;
    const time = Date.parse(iso);
    if (!Number.isFinite(time)) continue;
    localDate ??= new Intl.DateTimeFormat(undefined, {
      day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "numeric",
    });
    fields.push(iso, localDate.format(time));
  }
  return fields.join(" ").toLocaleLowerCase();
}

/** Each word must match somewhere on the same case. */
export function caseMatches(r: CaseRow, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  let text = searchText.get(r);
  if (text === undefined) {
    text = indexRow(r);
    searchText.set(r, text);
  }
  return q.toLocaleLowerCase().split(/\s+/).every((word) => text.includes(word));
}
