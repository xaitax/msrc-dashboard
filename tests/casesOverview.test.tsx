// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { version } from "../static/manifest.json";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppState, Msg } from "../src/shared/protocol";
import { _resetForTests, addEvents, putCases, putMessages } from "../src/store/db";
import { caseRec, msg } from "./helpers";

const state: AppState = {
  auth: "ok", syncing: false, progress: null, baselineDone: true, lastSyncAt: null,
  lastError: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null,
};
const unmount = () => act(() => render(null, document.body));
const listedCases = () => [...document.querySelectorAll<HTMLAnchorElement>("tbody a")].map(a => a.hash);

async function mount() {
  const { App } = await import("../src/dashboard/App");
  act(() => render(<App />, document.body));
  await vi.waitFor(() => expect(document.querySelector(".board")).toBeTruthy());
}

beforeEach(async () => {
  vi.stubGlobal("chrome", { runtime: {
    getManifest: () => ({ version }),
    sendMessage: async (msg: Msg) => msg.type === "state:get" ? state : undefined,
    onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
  } });
  vi.stubGlobal("fetch", async () => new Response("{}"));
  await _resetForTests();
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const createdOn = daysAgo(21);
  const occurredAt = daysAgo(1);
  await putCases([
    caseRec("VULN-11", null, { list: {
      title: "Zenith", ticketNumber: "100011", status: "REVIEW_REPRO", statusReason: "ADDITIONAL_INFORMATION_NEEDED",
      createdOn, lastActivityOn: occurredAt, unreadMessageCount: 3, raw: { isFlagged: true },
    } }),
    caseRec("VULN-12", null, { list: { title: "Beacon", ticketNumber: "100012", status: "NEW", createdOn, lastActivityOn: daysAgo(2) } }),
    caseRec("VULN-13", null, { list: { title: "Atlas", ticketNumber: "100013", status: "COMPLETE", createdOn, lastActivityOn: daysAgo(3) } }),
  ]);
  await putMessages([msg({ reportNumber: "VULN-11", createdOn })]);
  await addEvents([{
    key: "review", reportNumber: "VULN-11", ticketNumber: "100011", type: "status",
    oldValue: "NEW", newValue: "REVIEW_REPRO", summary: "New → Review / Repro",
    seen: false, own: false, occurredAt, detectedAt: occurredAt,
  }]);
  await mount();
});

afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
});

function filter(value: string) {
  const select = document.querySelector<HTMLSelectElement>("#case-view")!;
  select.value = value;
  act(() => { select.dispatchEvent(new Event("change", { bubbles: true })); });
}

describe("Cases overview", () => {
  it("shows both clock metrics, the latest update and message indicators on stage cards", () => {
    const card = document.querySelector('.card--case[href="#case=VULN-11"]')!;
    expect(card.querySelector(".card__clock")?.textContent).toMatch(/Day 21.*Since submission.*Receipt only.*MSRC activity/);
    expect(card.querySelector(".card__foot")?.textContent).toMatch(/Latest update.*Moved to Review \/ Repro/);
    expect(card.querySelector(".case-indicators")?.getAttribute("aria-label")).toMatch(/3 unread portal messages.*flagged message/);
    expect(card.textContent).toContain("Reply needed");
    expect(card.querySelector(".card__new")).toBeTruthy();
    expect(listedCases()).toEqual(["#case=VULN-13"]);
  });

  it("shows closed results after folding the table, and hides the shortcut for open-only results", () => {
    act(() => document.querySelector<HTMLButtonElement>("#closed-cases-title")!.click());
    expect(listedCases()).toEqual([]);
    filter("closed");
    expect(document.querySelector(".card--case")).toBeNull();
    expect(listedCases()).toEqual(["#case=VULN-13"]);
    filter("flagged");
    expect(document.querySelectorAll(".card--case")).toHaveLength(1);
    expect(document.querySelector(".boardbar__closed")).toBeNull();
    expect(document.querySelector("#closed-cases-title")).toBeNull();
    filter("all");
    expect(document.querySelectorAll(".card--case")).toHaveLength(2);
    expect(listedCases()).toEqual(["#case=VULN-13"]);
  });
});
