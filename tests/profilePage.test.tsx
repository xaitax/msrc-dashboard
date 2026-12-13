// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profileSummary, type Extras } from "../src/background/extras";
import { ProfilePage } from "../src/dashboard/components/Pages";
import type { ReleaseUpdate } from "../src/dashboard/useReleaseUpdate";

const email = "avery@example.com";
const city = "Sampletown";
const preference = "OptoutFromPublicRecognitionPrograms";
const notification = "CommsHub.MessageNotification";
const extras: Extras = {
  profile: {
    ...profileSummary(
      { displayName: "Avery", primaryEmail: email, addressCity: city, recognitionPreference: preference },
      [{ subscriptionTypeId: notification, deliveryMethod: "Email", digestType: "Daily" }],
    ),
    verified: false,
  },
  fetchedAt: Date.now(), recognition: null, error: null,
};
const sendMessage = vi.fn(async () => extras);
const appearance = { preference: "system" as const, systemDark: false, choose: vi.fn() };
const update: ReleaseUpdate = {
  installed: "1.0.0", result: null, checking: false, check: async () => {},
  available: null, showNotice: false, dismiss: () => {},
};

function button(text: string) {
  const found = [...document.querySelectorAll("button")].find(b => b.textContent?.trim() === text);
  if (!found) throw new Error(`Missing button: ${text}`);
  return found;
}

function expectPrivateDetailsHidden() {
  expect(document.body.innerHTML).not.toContain(email);
  expect(document.body.innerHTML).not.toContain(city);
  expect(button("Show").getAttribute("aria-expanded")).toBe("false");
}

beforeEach(async () => {
  vi.stubGlobal("chrome", { runtime: { sendMessage } });
  act(() => render(<ProfilePage appearance={appearance} update={update} />, document.body));
  await act(async () => {});
});

afterEach(() => {
  act(() => render(null, document.body));
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Profile", () => {
  it("only puts email and location in the DOM while revealed", () => {
    expectPrivateDetailsHidden();
    act(() => button("Show").click());
    expect(button("Hide").getAttribute("aria-expanded")).toBe("true");
    expect(document.body.textContent).toContain(email);
    expect(document.body.textContent).toContain(city);
    act(() => button("Hide").click());
    expectPrivateDetailsHidden();
  });

  it("conceals private details again when refreshing the profile", async () => {
    act(() => button("Show").click());
    expect(document.body.textContent).toContain(email);
    act(() => button("Refresh").click());
    await act(async () => {});
    expect(sendMessage).toHaveBeenLastCalledWith({ type: "extras:get", force: true });
    expectPrivateDetailsHidden();
  });

  it("offers three native appearance choices and keeps the Portal internals link", () => {
    const radios = [...document.querySelectorAll<HTMLInputElement>('input[type="radio"][name="appearance"]')];
    expect(radios.map(r => r.value).sort()).toEqual(["dark", "light", "system"]);
    expect(radios.find(r => r.checked)?.value).toBe("system");
    for (const choice of ["light", "dark", "system"]) {
      act(() => radios.find(r => r.value === choice)!.click());
      expect(appearance.choose).toHaveBeenLastCalledWith(choice);
    }
    expect(document.querySelector('a[href="#internals"]')).not.toBeNull();
  });

  it("describes verification, notifications and recognition preferences in plain language", () => {
    const text = document.body.textContent;
    expect(text).toMatch(/not verified|unverified/i);
    expect(text).toContain("Daily email");
    expect(text).not.toContain(notification);
    expect(text).toContain("Opted out");
    expect(text).not.toContain(preference);
  });
});
