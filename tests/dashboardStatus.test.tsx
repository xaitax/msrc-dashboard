// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { version } from "../static/manifest.json";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppState, Msg } from "../src/shared/protocol";
import { _resetForTests } from "../src/store/db";

const state = vi.fn<() => Promise<AppState>>();
const contains = vi.fn<({ origins }: { origins: string[] }) => Promise<boolean>>();
const listeners = new Set<(msg: Msg) => void>();
const signedOut: AppState = {
  auth: "signed_out", syncing: false, progress: null, baselineDone: false, lastSyncAt: null,
  lastError: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null,
};
const syncing: AppState = { ...signedOut, auth: "ok", syncing: true };

beforeEach(async () => {
  await _resetForTests();
  state.mockResolvedValue(signedOut);
  contains.mockReset().mockResolvedValue(true);
  vi.stubGlobal("chrome", {
    permissions: { contains },
    runtime: {
      getManifest: () => ({ version, host_permissions: ["https://msrc.microsoft.com/*", "https://api.msrc.microsoft.com/*"] }),
      sendMessage: async (msg: Msg) => msg.type === "state:get" ? state() : undefined,
      onMessage: {
        addListener: (fn: (msg: Msg) => void) => listeners.add(fn),
        removeListener: (fn: (msg: Msg) => void) => listeners.delete(fn),
      },
    },
  });
  vi.stubGlobal("fetch", async () => new Response("{}"));
});

afterEach(() => {
  act(() => render(null, document.body));
  listeners.clear();
  state.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mount(expected = "Sign in on the portal") {
  // ExportDialog reads the extension version when the module loads.
  const { App } = await import("../src/dashboard/App");
  act(() => render(<App />, document.body));
  await vi.waitFor(() => expect(document.body.textContent).toContain(expected));
}

async function expectSyncing() {
  await vi.waitFor(() => expect(document.body.textContent).toContain("Syncing…"));
  expect(document.body.textContent).not.toContain("Sign in on the portal");
  expect(document.body.textContent).not.toContain("Dashboard status unavailable");
}

describe("dashboard sign-in status", () => {
  it("opens the public Portal internals page before the first sync", async () => {
    const previous = location.hash;
    try {
      location.hash = "#internals";
      await mount("Portal internals");
      expect(document.querySelector("main.internals h1")?.textContent).toBe("Portal internals");
      expect(document.querySelector(".first-run")).toBeNull();
    } finally {
      location.hash = previous;
    }
  });

  it("reports only blocked sites and rechecks access when the window regains focus", async () => {
    contains.mockImplementation(async ({ origins }) => origins[0] !== "https://msrc.microsoft.com/*");
    await mount("Site access is blocked for msrc.microsoft.com");
    expect(document.body.textContent).not.toMatch(/api\.msrc|Sign in on the portal/);
    contains.mockResolvedValue(true);
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(document.body.textContent).toContain("Sign in on the portal"));
    expect(document.body.textContent).not.toContain("Site access is blocked");
  });

  it("keeps the worker's answer if the optional access check fails", async () => {
    contains.mockRejectedValue(new Error("Unavailable"));
    state.mockResolvedValue({ ...signedOut, lastError: "signed out: token endpoint 400", sessionStartedAt: Date.now() });
    await mount("MSRC couldn’t renew your sign-in");
    expect(document.querySelector(".top__sync-button")?.getAttribute("title")).not.toContain("Signed in since");
    expect(document.body.textContent).not.toContain("Site access is blocked");
  });

  it("times out a stalled status read and automatically retries once", async () => {
    await mount();
    state.mockClear().mockImplementationOnce(() => new Promise(() => {})).mockResolvedValue(syncing);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    for (const listener of listeners) listener({ type: "db:changed" });
    await vi.advanceTimersByTimeAsync(5250);
    await vi.waitFor(() => expect(document.body.textContent).toContain("Dashboard status unavailable"));
    await act(async () => {});
    await vi.advanceTimersByTimeAsync(2000);
    await expectSyncing();
    expect(state).toHaveBeenCalledTimes(2);
  });

  it("distinguishes an unreachable worker from sign-out and lets the user retry", async () => {
    state.mockRejectedValue(new Error("Worker unavailable"));
    await mount("Dashboard status unavailable");
    expect(document.body.textContent).not.toMatch(/signed out|no MSRC sign-in detected|sign in on the portal/i);
    state.mockResolvedValue(syncing);
    const retry = [...document.querySelectorAll("button")].find((b) => b.textContent === "Retry");
    expect(retry).toBeDefined();
    act(() => retry!.click());
    await expectSyncing();
  });

  it("lets a signed-out user check status from the header", async () => {
    await mount();
    expect(document.body.textContent).toContain("No MSRC sign-in detected.");
    const check = [...document.querySelectorAll<HTMLButtonElement>("header button")].find((b) =>
      (b.getAttribute("aria-label") ?? b.textContent).includes("Check sign-in status"),
    );
    expect(check).toBeDefined();
    state.mockResolvedValue(syncing);
    act(() => check!.click());
    await expectSyncing();
  });

  it("leaves the loading screen after a successful sync with no cases", async () => {
    state.mockResolvedValue({ ...signedOut, auth: "ok", baselineDone: true, lastSyncAt: Date.now() });
    await mount("Synced just now");
    expect(document.body.textContent).not.toMatch(/Loading|Starting|Sign in on the portal/i);
  });

  it("checks again on return from the portal even if the change message was missed", async () => {
    await mount();
    state.mockResolvedValue(syncing);
    document.dispatchEvent(new Event("visibilitychange"));
    await expectSyncing();
  });

  it("updates during a steady stream of progress messages without waiting for a pause", async () => {
    await mount();
    state.mockResolvedValue(syncing);
    state.mockClear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    for (let i = 0; i < 10; i++) {
      for (const listener of listeners) listener({ type: "db:changed" });
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(state).toHaveBeenCalled();
    await expectSyncing();
  });
});
