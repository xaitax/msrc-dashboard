// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { CasePanel } from "../src/dashboard/components/CasePanel";
import { buildView } from "../src/dashboard/data";
import { caseRec, file } from "./helpers";

// Keep the case panel offline, including its optional live guidance.
vi.mock("../src/dashboard/components/CaseGuide", () => ({ CaseGuide: () => null }));

afterEach(() => act(() => render(null, document.body)));

it("shows upload outcomes on the timeline and keeps unrecognized statuses in Files", () => {
  const files = ["completed", "failed", "inProgress", "queued", null].map((uploadStatus, i) => ({
    ...file(String(i), `document-${i}.txt`), raw: { uploadStatus },
  }));
  const view = buildView([caseRec("VULN-1", null, { files })], [], [], {
    auth: "signed_out", lastSyncAt: null, lastError: null, syncing: false, baselineDone: true,
    progress: null, sessionStartedAt: null, sessionExpiresAt: null, lastSessionLengthMs: null,
  });
  act(() => render(<CasePanel view={view} row={view.rows[0]!} onAnnotationChange={() => {}} onSelectTag={() => {}} />, document.body));
  const labels = [...document.querySelectorAll(".tl__record-kind")].map((el) => el.textContent);
  expect(labels).toEqual(["Attachment uploaded", "Upload failed", "Upload in progress", "Attachment", "Attachment"]);
  act(() => document.querySelector<HTMLButtonElement>("#case-tab-files")!.click());
  expect([...document.querySelectorAll(".files td:last-child")].map((el) => el.textContent)).toEqual([
    "Attachment uploaded", "Upload failed", "Upload in progress", "queued", "—",
  ]);
});
