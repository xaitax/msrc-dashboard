// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profileSummary, type Extras } from "../src/background/extras";
import { RecognitionPage } from "../src/dashboard/components/Pages";
import { buildView } from "../src/dashboard/data";
import type { AppState } from "../src/shared/protocol";
import { caseRec } from "./helpers";

const publicName = "Avery River";
const state: AppState = {
  auth: "ok", lastSyncAt: Date.now(), lastError: null, syncing: false, baselineDone: true,
  progress: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null,
};
const view = buildView([
  caseRec("VULN-21", { casePoint: 25, bounty: { status: "AWARDED_CLOSED", amount: 2500, program: "Azure" } }),
  caseRec("VULN-22", { casePoint: 15, bounty: { status: "AWARDED_REVIEWED", amount: 750, program: "Windows" } }),
  caseRec("VULN-23", { casePoint: 0, bounty: { status: "PENDING_REVIEW" } }),
], [], [], state);

const extras: Extras = {
  fetchedAt: Date.now(), error: null,
  profile: profileSummary({ displayName: publicName, recognitionPreference: "PreferedNameForPublicRecognition",
    preferredPaymentProviderId: "provider-1" }, [], [{ id: "provider-1", paymentProcessor: "Intigriti" }]),
  recognition: {
    year: 2026, leaderboards: [], honorableMentions: [{ year: 2027, researchers: [{ displayName: publicName }] }],
    allTime: [{ year: 2025, quarter: 4, product: null, leaderboardRanks: Array.from({ length: 60 }, (_, i) => ({
      // The matching entry shares the previous rank, beyond the first page of a long list.
      rank: i === 55 ? 55 : i + 1, displayName: i === 55 ? publicName : `Researcher ${i + 1}`,
    })) }],
  },
};
const sendMessage = vi.fn<() => Promise<Extras>>();

async function mount() {
  act(() => render(<RecognitionPage view={view} />, document.body));
  await act(async () => {});
}

beforeEach(() => {
  location.hash = "#recognition";
  vi.stubGlobal("chrome", { runtime: { sendMessage } });
  sendMessage.mockResolvedValue(extras);
});
afterEach(() => {
  act(() => render(null, document.body));
  vi.unstubAllGlobals();
  sendMessage.mockReset();
});

describe("Recognition overview", () => {
  it("keeps private award subtotals and the per-case points breakdown visible independently of public lists", async () => {
    sendMessage.mockResolvedValue({ ...extras, recognition: null, error: "Public lists unavailable" });
    await mount();
    expect(document.body.textContent).toContain("$3,250");
    expect(document.body.textContent).toContain("$2,500");
    expect(document.body.textContent).toContain("$750");
    expect(document.body.textContent).toContain("Intigriti");
    const points = Array.from(document.querySelectorAll("button")).find(b => /case points/i.test(b.textContent ?? ""));
    expect(points?.textContent).toContain("40");
    act(() => points!.click());
    expect(points!.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector('a[href="#case=VULN-21"]')).toBeTruthy();
  });

  it("labels full-name matches before showing the published ranks and opens the matching row", async () => {
    await mount();
    const panel = document.querySelector(".recognition-public")!;
    expect(panel.querySelector("h2")?.textContent).toBe("Published name matches");
    expect(panel.querySelector(".recognition-name")?.textContent).toContain("omit account IDs");
    expect(panel.querySelector(".recognition-name + .recognition-matches")).toBeTruthy();
    const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href*="edition="]')];
    const quarterly = links.find(a => /Q4.*2025|2025.*Q4/.test(a.textContent ?? ""));
    expect(quarterly?.textContent).toMatch(/#55\s+of\s+60/);
    expect(links.some(a => /2027/.test(a.textContent ?? "") && /mention/i.test(a.textContent ?? ""))).toBe(true);

    const target = new URLSearchParams(quarterly!.hash.split("?")[1]);
    act(() => render(<RecognitionPage view={view} lists={{ edition: target.get("edition"), match: target.get("match") === "1" }} />, document.body));
    await act(async () => {});
    const selected = document.querySelector("tbody tr.recognition-match");
    expect(selected?.querySelector("td")?.textContent).toBe("#55");
    expect(selected?.querySelector('th[scope="row"]')?.textContent).toContain(publicName);
    expect(selected?.querySelector(".recognition-match-label")?.textContent).toBe("Name match");
    expect(document.querySelector("#edition-title + small")?.textContent).not.toContain("Jul");

    act(() => render(<RecognitionPage view={view} lists={{ edition: "mentions/2027", match: false }} />, document.body));
    expect(document.querySelector("#edition-title + small")?.textContent).toContain("FY2027 · Jul 2026 – Jun 2027");
  });

  it.each(["Alex", "雪", "@researcher"])("keeps all editions and exact duplicate rows accessible for %s", async name => {
    const profile = profileSummary({ displayName: name, recognitionPreference: "PreferedNameForPublicRecognition" }, [], []);
    const researchers = [name, name + " Jr", " " + name + " ", name.toUpperCase()].map(displayName => ({ displayName }));
    sendMessage.mockResolvedValue({ ...extras, profile, recognition: { year: 2026, leaderboards: [], allTime: [],
      honorableMentions: [{ year: 2026, researchers }, { year: 2025, researchers: [{ displayName: name }] }] } });
    await mount();
    const panel = document.querySelector(".recognition-public")!;
    const disclosure = panel.querySelector("details");
    if (name.startsWith("@")) {
      expect(disclosure).toBeNull();
    } else {
      expect(disclosure?.open).toBe(false);
      expect(disclosure?.querySelector("summary")?.textContent).toBe("Show 2 matching editions");
      disclosure!.open = true;
    }
    expect(panel.querySelectorAll(".recognition-matches a")).toHaveLength(2);
    const link = panel.querySelector<HTMLAnchorElement>('a[href*="mentions%2F2026"]')!;
    expect(link.textContent).toContain("3 matching entries");
    const params = new URLSearchParams(link.hash.split("?")[1]);
    act(() => render(<RecognitionPage view={view} lists={{ edition: params.get("edition"), match: params.get("match") === "1" }} />, document.body));
    await act(async () => {});
    expect(document.querySelector<HTMLInputElement>('[type="search"]')?.value).toBe(name);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(document.querySelectorAll("tbody .recognition-match-label")).toHaveLength(3);
    expect(document.querySelector("tbody [tabindex]")).toBeNull();
    const input = document.querySelector<HTMLInputElement>('[type="search"]')!;
    act(() => { input.value = ""; input.dispatchEvent(new Event("input")); });
    expect(document.querySelectorAll("tbody tr")).toHaveLength(4);
  });

  it("keeps anonymous recognition preferences out of public matches even with a stale cached name", async () => {
    const profile = { ...extras.profile!, recognitionPreference: "AnonymousForPublicRecognition" };
    sendMessage.mockResolvedValue({ ...extras, profile });
    await mount();
    expect(document.querySelector(".recognition-public")?.textContent).toContain("preference is anonymous");
    expect(document.querySelector(".recognition-matches")).toBeNull();
  });

  it("explains why an opted-in Anonymous label is excluded", async () => {
    const profile = { ...extras.profile!, publicName: "Anonymous" };
    sendMessage.mockResolvedValue({ ...extras, profile });
    await mount();
    expect(document.querySelector(".recognition-public")?.textContent).toContain("Anonymous entries are excluded");
    expect(document.querySelector(".recognition-name")).toBeNull();
  });
});
