// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CaseRegister, focusClosedCases } from "../src/dashboard/components/CaseRegister";
import { buildView } from "../src/dashboard/data";
import type { ReportListItem } from "../src/shared/types";
import { caseRec } from "./helpers";

function makeRow(id: number, status: string, fields: Partial<ReportListItem> = {}) {
  const record = caseRec(`VULN-${id}`, null, { list: { ticketNumber: String(id), status, ...fields } });
  return buildView([record], [], [], {
    auth: "ok", lastSyncAt: null, lastError: null, syncing: false, baselineDone: true,
    progress: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null,
  }).rows[0]!;
}

function mount(rows: ReturnType<typeof makeRow>[]) {
  const open = vi.fn();
  act(() => render(<CaseRegister rows={rows} onOpen={open} />, document.body));
  return open;
}

const column = (col: number) => [...document.querySelectorAll(`tbody tr > :nth-child(${col})`)].map(cell => cell.textContent);
const headings = () => [...document.querySelectorAll("thead th")].map(cell => cell.textContent);

afterEach(() => {
  act(() => render(null, document.body));
  vi.restoreAllMocks();
});

describe("Closed cases register", () => {
  it("keeps closed outcomes distinct and exposes all CVEs, even on a single report", () => {
    const resolved = makeRow(15, "COMPLETE_RESOLVED");
    resolved.cves = ["CVE-2099-10012", "CVE-2099-10013"];
    mount([resolved, makeRow(9, "COMPLETE_DUPLICATE"), makeRow(8, "COMPLETE_NA"), makeRow(7, "COMPLETE"), makeRow(5, "CLOSED")]);
    expect(headings()).toEqual(["Case", "Outcome", "CVE", "Latest activity"]);
    expect(column(2)).toEqual(["Resolved", "Duplicate", "Complete · N/A", "Complete", "Closed"]);
    expect(column(3)).toEqual(["CVE-2099-10012, CVE-2099-10013", "—", "—", "—", "—"]);
    expect(document.querySelectorAll("tbody .stage-icon")).toHaveLength(5);
  });

  it("opens by default and restores the folded register and keyboard focus on a Closed jump", async () => {
    mount([makeRow(10, "COMPLETE")]);
    const toggle = document.querySelector<HTMLButtonElement>("button#closed-cases-title")!;
    const scroll = vi.spyOn(toggle, "scrollIntoView");
    expect(toggle.textContent).toMatch(/Closed cases\s*1/);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(panel.querySelector("table")).toBeTruthy();
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
    act(() => focusClosedCases());
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector("table")).toBeTruthy();
    await vi.waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it("shows tags, unseen updates and portal indicators separately and leaves private note text out", () => {
    const row = makeRow(21, "CLOSED", {
      title: "Example title", statusReason: "ADDITIONAL_INFORMATION_NEEDED",
      unreadMessageCount: 3, raw: { isFlagged: true },
    });
    row.annotation = { reportNumber: row.reportNumber, tags: ["Beta", "Alpha"], note: "private text" };
    row.unseen = true;
    mount([row]);
    const link = document.querySelector("tbody a")!;
    expect(link.textContent).toContain("#21");
    expect(link.textContent).toContain("Example title");
    expect(link.textContent).toContain("Alpha, Beta");
    expect(link.outerHTML).not.toContain("private text");
    expect(link.querySelector('[aria-label="New since your last visit"]')).toBeTruthy();
    expect(link.querySelector('[aria-label="Reply needed"]')).toBeTruthy();
    expect(link.querySelector('[aria-label*="3 unread portal messages"][aria-label*="flagged message"]')).toBeTruthy();
  });

  it("renders the latest change with its icon and full timestamp or an honest fallback", () => {
    const row = makeRow(12, "COMPLETE");
    const at = "2026-08-14T01:23:45Z";
    row.lastChangeAt = at;
    row.lastChange = {
      key: "finished", reportNumber: row.reportNumber, ticketNumber: row.ticketNumber,
      type: "status", oldValue: "DEVELOP", newValue: "COMPLETE", summary: "Develop → Complete",
      seen: true, own: false, occurredAt: at, detectedAt: at,
    };
    mount([row, makeRow(13, "CLOSED"), makeRow(14, "CLOSED", { lastActivityOn: null })]);
    const cell = document.querySelector("tbody td:last-child")!;
    expect(cell.textContent).toContain("Moved to Complete");
    expect(cell.querySelector('[title="Develop to Complete"]')).toBeTruthy();
    expect(cell.querySelector(".chg__icon--status svg")).toBeTruthy();
    expect(cell.querySelector("time")?.title).toBe(new Date(at).toLocaleString());
    expect(column(4)[1]).toContain("Last portal activity");
    expect(column(4)[2]).toBe("No activity recorded");
  });

  it("keeps native modified links and opens ordinary clicks in the dashboard", () => {
    const open = mount([makeRow(18, "COMPLETE", { ticketNumber: null })]);
    const link = document.querySelector<HTMLAnchorElement>("tbody a")!;
    expect(link.textContent).toContain("VULN-18");
    expect(link.getAttribute("href")).toBe("#case=VULN-18");
    const handled: boolean[] = [];
    link.addEventListener("click", (event) => {
      handled.push(event.defaultPrevented);
      event.preventDefault(); // Keep the test in the current document.
    });
    for (const options of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, {}]) {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...options }));
    }
    expect(handled).toEqual([false, false, false, false, false, true]);
    expect(open).toHaveBeenCalledExactlyOnceWith("VULN-18");
  });

  it("omits the register when there are no closed cases", () => {
    mount([]);
    expect(document.querySelector("button, table")).toBeNull();
    expect(focusClosedCases).not.toThrow();
  });
});
