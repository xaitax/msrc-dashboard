// @vitest-environment happy-dom
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { CaseFacts } from "../src/dashboard/components/CaseFacts";
import { buildView } from "../src/dashboard/data";
import type { AppState } from "../src/shared/protocol";
import type { CaseRecord } from "../src/shared/types";
import { caseRec } from "./helpers";

const state: AppState = {
  auth: "ok", lastSyncAt: null, lastError: null, syncing: false, baselineDone: true,
  progress: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null,
};
const host = document.createElement("div");
afterEach(() => render(null, host));

function show(record: CaseRecord) {
  const view = buildView([record], [], [], state);
  render(<CaseFacts row={view.rows[0]!} />, host);
}

function fact(label: string) {
  return [...host.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;
}

describe("case facts", () => {
  it("shows the latest reason and tracking ID, with the right component for each product", () => {
    show(caseRec("VULN-3", {
      externalId: "OLD-31", statusReason: "STALE_REASON", aiSafetyImpact: "FAIRNESS",
      targetList: [
        { product: "One", componentName: "Viewer", componentVersion: "2.3" },
        { product: "Two", componentName: "Editor", componentVersion: "7.1" },
      ],
    }, { list: { statusReason: "ADDITIONAL_INFORMATION_NEEDED", externalId: "T-17" } }));
    expect(fact("Status reason")).toBe("Additional Information Needed");
    expect(fact("External tracking ID")).toBe("T-17");
    expect(fact("AI harm category")).toBe("Fairness");
    const products = [...host.querySelectorAll(".case-facts__products li")];
    expect(products).toHaveLength(2);
    expect(products[0]?.textContent).toMatch(/One.*Viewer.*2\.3/);
    expect(products[1]?.textContent).toMatch(/Two.*Editor.*7\.1/);
  });

  it("respects a cleared list field while reading details for older records missing the field", () => {
    const record = caseRec("VULN-4", { externalId: "T-18", statusReason: "STALE", aiSafetyImpact: "FAIRNESS" },
      { list: { raw: { aiSafetyImpact: null } } });
    show(record);
    expect(fact("Status reason")).toBeUndefined();
    expect(fact("External tracking ID")).toBeUndefined();
    expect(fact("AI harm category")).toBeUndefined();
    delete record.list.raw.externalId;
    show(record);
    expect(fact("External tracking ID")).toBe("T-18");
  });

  it("uses current list values while details lag and withholds a previous award amount", () => {
    show(caseRec("VULN-1", {
      casePoint: 20, unreadMessageCount: 3, bounty: { status: "AWARD_PENDING_REVIEWED", amount: 1800 }, targetList: [],
    }, { list: {
      bountyStatus: "AWARDED_REVIEWED", unreadMessageCount: 0,
      raw: { casePoint: 0, targetList: [{ product: "Example Suite" }] },
    } }));
    expect(fact("Recognition points")).toBe("0 pts");
    expect(fact("Unread in portal")).toBeUndefined();
    expect(host.textContent).toContain("Awarded – Reviewed");
    expect(host.textContent).not.toContain("$1,800");
    expect(host.querySelector(".case-facts__products")?.textContent).toContain("Example Suite");
  });

  it("keeps matching award and product details and distinguishes unknown points from zero", () => {
    show(caseRec("VULN-2", {
      unreadMessageCount: 0, bounty: { status: "AWARDED_CLOSED", amount: 1800 },
      targetList: [{ product: "Example Suite", productVersion: "3.4" }],
    }, { list: {
      bountyStatus: "AWARDED_CLOSED", unreadMessageCount: 2, raw: { targetList: [{ product: "Example Suite" }] },
    } }));
    expect(fact("Recognition points")).toBeUndefined();
    expect(fact("Unread in portal")).toBe("2");
    expect(host.textContent).toContain("$1,800");
    expect(host.querySelector(".case-facts__products")?.textContent).toContain("3.4");
  });
});
