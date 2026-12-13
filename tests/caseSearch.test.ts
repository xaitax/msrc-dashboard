import { describe, expect, it } from "vitest";
import { caseMatches } from "../src/dashboard/caseSearch";
import { buildView } from "../src/dashboard/data";
import type { CaseRecord } from "../src/shared/types";
import { caseRec } from "./helpers";

function rowFor(record: CaseRecord) {
  return buildView([record], [], [], {
    auth: "ok", lastSyncAt: null, lastError: null, syncing: false, baselineDone: true,
    progress: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null,
  }).rows[0]!;
}

const createdOn = "2026-05-18T16:23:00Z";
const lastActivityOn = "2026-09-09T07:45:00Z";
const row = rowFor(caseRec("VULN-732", null, {
  list: {
    id: "acbe219b-efb7-4d08-9814-4357fa5c3473", ticketNumber: "831942", externalId: "CUSTOM-57",
    title: "", status: "PRE_RELEASE", statusReason: "ADDITIONAL_INFORMATION_NEEDED",
    severity: "IMPORTANT", securityImpact: "INFORMATION_DISCLOSURE", bountyStatus: "AWARDED_CLOSED",
    createdOn, lastActivityOn,
    raw: {
      summary: "Schedule &amp; calendar", casePoint: 375, target: "DOTNET_FRAMEWORK",
      targetList: [{ product: "AZURE_DEV_OPS" }, { product: "SHARE_POINT" }],
    },
  },
}));

describe("case search", () => {
  it("finds components, versions and AI harm labels without reintroducing cleared references", () => {
    const r = rowFor(caseRec("VULN-20", {
      externalId: "OLD-456", aiSafetyImpact: "INFORMATION_INTEGRITY_GENERAL",
      targetList: [{ product: "Example", productVersion: "2026.1", componentName: "Viewer", componentVersion: "1.9" }],
    }));
    expect(caseMatches(r, "viewer 1.9 2026.1 general")).toBe(true);
    expect(caseMatches(r, "OLD-456")).toBe(false);
  });

  it("finds the fallback summary, IDs and points across fields, in any order", () => {
    expect(caseMatches(row, "  CUSTOM-57  calendar\tVULN-732 831942 375 acbe219b &  ")).toBe(true);
    expect(caseMatches(row, "calendar unknown-word")).toBe(false);
    expect(caseMatches(row, "  ")).toBe(true);
  });

  it("matches portal labels as well as their original codes", () => {
    expect(caseMatches(row, "pre-release information needed Awarded – Closed IMPORTANT disclosure")).toBe(true);
    expect(caseMatches(row, "PRE_RELEASE ADDITIONAL_INFORMATION_NEEDED AWARDED_CLOSED INFORMATION_DISCLOSURE")).toBe(true);
    expect(caseMatches(row, ".NET framework Azure DevOps SharePoint")).toBe(true);
    expect(caseMatches(row, "DOTNET_FRAMEWORK AZURE_DEV_OPS SHARE_POINT")).toBe(true);
  });

  it("matches ISO and local submission and activity dates", () => {
    for (const iso of [createdOn, lastActivityOn]) {
      const stamp = new Date(iso).toLocaleString(undefined, {
        day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "numeric",
      });
      expect(caseMatches(row, iso)).toBe(true);
      expect(caseMatches(row, stamp)).toBe(true);
    }
  });

  it("keeps title, CVE, tag and note search and picks up fresh annotations", () => {
    const r = {
      ...row, title: "Example title", cves: ["CVE-2026-45678"],
      annotation: { reportNumber: row.reportNumber, tags: ["Wartung"], note: "Überprüfen" },
    };
    expect(caseMatches(r, "wartung CVE-2026-45678 überprüfen EXAMPLE")).toBe(true);
    expect(caseMatches({ ...r, annotation: { ...r.annotation, note: "" } }, "überprüfen")).toBe(false);
  });

  it("uses detail metadata when available and ignores stale bounty status and malformed fields", () => {
    const r = rowFor(caseRec("VULN-19", {
      targetList: [null, {}, { product: "AI" }], severity: "LOW", bounty: { status: "PENDING_REVIEW" },
    }, { list: { bountyStatus: "AWARDED_REVIEWED", createdOn: "invalid", lastActivityOn: null } }));
    expect(caseMatches(r, "Copilot low awarded")).toBe(true);
    expect(caseMatches(r, "pending")).toBe(false);
    expect(caseMatches(r, "undefined")).toBe(false);
  });
});
