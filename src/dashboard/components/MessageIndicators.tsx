import { portalFlagged, portalUnread } from "../board";
import type { CaseRow } from "../data";
import { CaseIcon } from "./CaseIcon";

export function MessageIndicators({ row }: { row: CaseRow }) {
  const unread = portalUnread(row);
  const flagged = portalFlagged(row);
  if (!unread && !flagged) return null;
  const label = [unread && `${unread} unread portal message${unread === 1 ? "" : "s"}`, flagged && "Contains a flagged message"].filter(Boolean).join(". ");
  return (
    <span class="case-indicators" role="img" aria-label={label} title={label}>
      {unread > 0 && <><CaseIcon name="message" />{unread}</>}
      {flagged && <span class="case-indicators__flag"><CaseIcon name="flag" /></span>}
    </span>
  );
}
