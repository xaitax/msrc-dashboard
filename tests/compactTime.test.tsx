// @vitest-environment happy-dom
import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompactDate } from "../src/dashboard/components/CompactTime";

const now = new Date(2026, 11, 13, 14, 30);
const host = document.createElement("div");
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => {
  render(null, host);
  vi.useRealTimers();
});

describe("CompactDate", () => {
  const earlier = new Date(2026, 11, 10).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  it.each([[0, "Just now"], [14, "14m ago"], [180, "3h ago"], [900, "Yesterday"], [4320, earlier]] as const)(
    "formats an event %i minutes ago with an exact timestamp", (minutes, label) => {
      const at = new Date(now.getTime() - minutes * 60_000);
      render(<CompactDate at={at.toISOString()} />, host);
      expect(host.textContent).toBe(label);
      expect(host.querySelector("time")?.getAttribute("datetime")).toBe(at.toISOString());
      expect(host.querySelector("time")?.title).toBe(at.toLocaleString());
    },
  );
  it("shows a dash for an invalid date", () => {
    render(<CompactDate at="invalid" />, host);
    expect(host.textContent).toBe("—");
  });
});
