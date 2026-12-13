import { useState } from "preact/hooks";
import { sortedTags } from "../../core/annotations";
import { changeTextParts } from "../../core/changeText";
import { humanizeEnum } from "../../core/derive";
import type { CaseRow } from "../data";
import { CaseIcon } from "./CaseIcon";
import { ChangeText } from "./ChangeText";
import { CompactDate } from "./CompactTime";
import { activityIcon, boardCaseLabel, previewSummary } from "./eventStyle";
import { MessageIndicators } from "./MessageIndicators";

type OpenCase = (rn: string) => void;

/** The board's Closed shortcut must also work after folding the register. */
export function focusClosedCases() {
  const toggle = document.getElementById("closed-cases-title");
  if (!toggle) return;
  if (toggle.getAttribute("aria-expanded") === "false") toggle.click();
  toggle.focus({ preventScroll: true });
  // Let the expanded rows take up space before scrolling the heading into place.
  requestAnimationFrame(() => toggle.scrollIntoView({ block: "start" }));
}

function ClosedIcon() {
  return (
    <svg class="stage-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9">
      <circle cx="10" cy="10" r="7.6" />
      <path d="m6 10 2.8 2.8 5-5.4" />
    </svg>
  );
}

function CaseLink({ row, onOpen }: { row: CaseRow; onOpen: OpenCase }) {
  const tags = sortedTags(row.annotation.tags).join(", ");
  return (
    <a class="case-register__link" href={`#case=${row.reportNumber}`} onClick={(e) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onOpen(row.reportNumber);
    }}>
      <span class="case-register__identity">
        <span class="case-register__id" title={row.reportNumber}>{boardCaseLabel(row)}</span>
        {row.unseen && <span class="case-register__new" role="img" aria-label="New since your last visit" title="New since your last visit" />}
        <MessageIndicators row={row} />
        {row.actionNeeded && <span class="case-register__reply" role="img" aria-label="Reply needed" title="Reply needed"><CaseIcon name="reply" /></span>}
      </span>
      <span class="case-register__title" title={row.title || undefined}>{row.title || row.reportNumber}</span>
      {tags && <span class="case-register__tags" title={`Tags: ${tags}`}>{tags}</span>}
    </a>
  );
}

function LatestActivity({ row }: { row: CaseRow }) {
  const { lastChange: event, lastChangeAt: at } = row;
  const icon = event && activityIcon(event);
  return (
    <div class="case-register__activity">
      {icon && <span class={`case-register__icon chg__icon--${icon}`}><CaseIcon name={icon} /></span>}
      <span class="case-register__summary" title={event ? changeTextParts(event).join(" to ") : undefined}>
        {event ? <ChangeText event={event} text={previewSummary(event)} /> : at ? "Last portal activity" : "No activity recorded"}
      </span>
      {at && <CompactDate at={at} />}
    </div>
  );
}

function statusLabel(row: CaseRow) {
  if (row.status === "COMPLETE_DUPLICATE") return "Duplicate";
  if (row.status === "COMPLETE_RESOLVED") return "Resolved";
  return humanizeEnum(row.status) || "Unknown";
}

export function CaseRegister({ rows, onOpen }: { rows: CaseRow[]; onOpen: OpenCase }) {
  const [expanded, setExpanded] = useState(true);
  if (!rows.length) return null;
  return (
    <section class="case-register" aria-labelledby="closed-cases-title">
      <h2 class="case-register__heading">
        <button type="button" class="case-register__toggle" id="closed-cases-title" aria-expanded={expanded}
          aria-controls="closed-cases-table" onClick={() => setExpanded(!expanded)}>
          <ClosedIcon />
          Closed cases <span class="case-register__count">{rows.length}</span>
          <CaseIcon name="chevron" />
        </button>
      </h2>
      <div class="case-register__frame" id="closed-cases-table" hidden={!expanded}>
        {expanded && (
          <table aria-labelledby="closed-cases-title">
            <thead>
              <tr>
                <th scope="col">Case</th>
                <th scope="col">Outcome</th>
                <th scope="col">CVE</th>
                <th scope="col">Latest activity</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.reportNumber}>
                  <th scope="row"><CaseLink row={row} onOpen={onOpen} /></th>
                  <td>
                    <span class="case-register__stage">
                      <ClosedIcon />
                      {statusLabel(row)}
                    </span>
                  </td>
                  <td class="case-register__detail">{row.cves.join(", ") || "—"}</td>
                  <td><LatestActivity row={row} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
