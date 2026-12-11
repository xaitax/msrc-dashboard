import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "../src/background/auth";
import { getExtras, normalizeAllTime, profileSummary } from "../src/background/extras";
import { ALL_TIME_RANKS_QUERY, HONORABLE_MENTIONS_QUERY, LEADERBOARD_QUERY, LEADERBOARD_RANKS_BY_EVENT_QUERY } from "../src/background/queries";
import { _resetForTests, META, setMeta } from "../src/store/db";

describe("normalizeAllTime", () => {
  it("maps the aliased 'name' field onto displayName", () => {
    expect(normalizeAllTime([{ year: 2026, quarter: 2, product: null, leaderboardRanks: [{ rank: 3, points: 10, name: "X" }] }])).toEqual([
      { year: 2026, quarter: 2, product: null, leaderboardRanks: [{ rank: 3, displayName: "X", points: 10 }] },
    ]);
  });
});

describe("profileSummary", () => {
  it("keeps what the Profile page shows and separates private details", () => {
    const p = profileSummary(
      {
        displayName: "Preferred Public Name",
        givenName: "Jane",
        surname: "Researcher",
        primaryEmail: "a@example.com",
        addressCity: "Springfield",
        addressCountry: "DE",
        websiteList: ["https://example.com"],
        recognitionPreference: "PreferedNameForPublicRecognition",
        acknowledgement: { name: "Jane Researcher (@janer)", socialMediaUrl: "https://linkedin.example" },
        preferredPaymentProviderId: "secret-id",
      },
      [{ subscriptionTypeId: "NewMessage", deliveryMethod: "Email", digestType: "Immediate" }],
    );
    expect(p.publicName).toBe("Preferred Public Name");
    expect(p.name).toBe("Jane Researcher");
    expect(p.websites).toEqual(["https://example.com"]);
    expect(p.private).toEqual({ email: "a@example.com", location: "Springfield, DE" });
    expect(JSON.stringify(p)).not.toContain("secret-id");
    expect(p.subscriptions).toEqual([{ type: "NewMessage", delivery: "Email", digest: "Immediate" }]);
  });
  it("matches only an opted-in preferred name", () => {
    const privateFields = { givenName: "Legal", surname: "Name", acknowledgement: { name: "Report credit" } };
    expect(profileSummary({ ...privateFields, displayName: "Alias", recognitionPreference: "AnonymousForPublicRecognition" }, []).publicName).toBe("");
    expect(profileSummary({ ...privateFields, recognitionPreference: "PreferedNameForPublicRecognition" }, []).publicName).toBe("");
  });
});

describe("profileSummary → report defaults", () => {
  it("carries the default acknowledgement and the anonymous preference for new reports", () => {
    const p = profileSummary({ displayName: "A", anonymousSubmission: true, acknowledgement: { name: "A B", company: "Co", companyUrl: null, emailAddress: "a@x", socialMediaUrl: "https://s" } }, []);
    expect(p.reportDefaults).toEqual({ ack: { name: "A B", company: "Co", companyUrl: "", emailAddress: "a@x", socialMediaUrl: "https://s" }, anonymous: true });
    expect(profileSummary({ displayName: "A" }, []).reportDefaults).toEqual({ ack: null, anonymous: false });
  });
});

describe("profileSummary → payout", () => {
  it("names the bounty payout provider but drops its ids and payout e-mail", () => {
    const p = profileSummary({ displayName: "A", preferredPaymentProviderId: "pp-1" }, [], [{ id: "pp-1", paymentProcessor: "Intigriti", paymentId: "pay@example.com" }]);
    expect(p.payout).toBe("Intigriti");
    expect(JSON.stringify(p)).not.toContain("pay@example.com");
    expect(JSON.stringify(p)).not.toContain("pp-1");
    expect(profileSummary({ displayName: "A" }, []).payout).toBeNull();
  });
});

describe("recognized publications from MSRC", () => {
  const june = Date.parse("2026-06-30T23:59:00Z");
  const july = Date.parse("2026-07-01T00:01:00Z");

  // These fixtures exercise the different pagination units used by MSRC.
  function mockPortal() {
    const fixture = {
      archiveCalls: [] as number[], failedMention: 0, failedProfile: false, repeatArchive: false,
      failedSubscriptions: false, email: "sample@example.com",
    };
    vi.spyOn(auth, "getAccessToken").mockResolvedValue("private-test-token");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const json = (v: unknown) => Response.json(v);
      if (!init.body) {
        if (url.endsWith("/subscriptions")) {
          return fixture.failedSubscriptions ? new Response("", { status: 503 }) : json({ value: [{ subscriptionTypeId: "NewMessage", deliveryMethod: "Email" }] });
        }
        if (url.endsWith("/me/verified")) return json(true);
        if (!url.endsWith("/me")) return json({ value: [] });
        return fixture.failedProfile ? new Response("", { status: 503 }) : json({ displayName: "Public Alias", primaryEmail: fixture.email, recognitionPreference: "PreferedNameForPublicRecognition" });
      }
      expect(init.credentials).toBe("omit");
      expect(new Headers(init.headers).has("Authorization")).toBe(false);
      const { query, variables: { year, skip } } = JSON.parse(String(init.body));
      if (query === HONORABLE_MENTIONS_QUERY) {
        if (year === fixture.failedMention) return new Response("", { status: 503 });
        return json({ data: { honorableMentions: { year, researchers: [{ displayName: "Public Alias" }] } } });
      }
      if (query === LEADERBOARD_QUERY) {
        return json({ data: { leaderboard: { totalCount: 2, items: [{ id: "lb-" + skip, year, bountyProgram: "ALL", period: skip ? "ANNUAL" : "MIDYEAR", leaderboardRanks: [] }] } } });
      }
      if (query === ALL_TIME_RANKS_QUERY) {
        fixture.archiveCalls.push(skip);
        const archive = { id: "a-" + (fixture.repeatArchive ? 0 : skip), year: 2026, quarter: 2, product: "sample-" + skip, leaderboardRanks: [] };
        return json({ data: { leaderboardAllTimeRanks: { items: skip < 2 ? [archive] : [] } } });
      }
      if (query === LEADERBOARD_RANKS_BY_EVENT_QUERY) {
        expect(skip).toBe(0);
        const ranks = Array.from({ length: 61 }, (_, i) => ({ rank: i + 1, displayName: "Name " + i }));
        return json({ data: { leaderboardRanksByEvent: { totalCount: 1, items: [{ year: 2026, leaderboardRanks: ranks }] } } });
      }
      throw new Error("Unexpected operation");
    });
    return fixture;
  }

  beforeEach(_resetForTests);
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("fetches the new fiscal edition across a July rollover even with a recent cache", async () => {
    const fixture = mockPortal();
    const old = await getExtras(false, june);
    expect(old.recognition?.honorableMentions.map((r) => r.year)).toEqual([2026]);
    const fresh = await getExtras(false, july);
    expect(fresh.recognition?.honorableMentions.map((r) => r.year)).toEqual([2027, 2026]);
    expect(fresh.recognition?.leaderboards).toHaveLength(2);
    expect(fresh.recognition?.events?.[0]?.leaderboardRanks).toHaveLength(61);
    expect(fresh.recognition?.checkedAt).toBe(july);
    expect(fresh.error).toBeNull();
    expect(fixture.archiveCalls).toEqual([0, 1, 2, 0, 1, 2]);
  });

  it("retains old editions on partial refresh and exposes the failed coverage", async () => {
    const fixture = mockPortal();
    await getExtras(false, june);
    fixture.failedMention = 2026;
    fixture.repeatArchive = true;
    const partial = await getExtras(true, july);
    expect(partial.recognition?.honorableMentions.map((r) => r.year)).toEqual([2027, 2026]);
    expect(partial.recognition?.allTime.map((t) => t.product)).toEqual(["sample-0", "sample-1"]);
    expect(partial.recognition?.checkedAt).toBe(june);
    expect(partial.recognition?.unavailable).toEqual(["Historical rankings", "Special Mentions FY2026"]);
    expect(partial.error).toBeTruthy();
  });

  it("reads the public lists independently and never matches a legacy identity fallback", async () => {
    const old = profileSummary({ givenName: "Private" }, []);
    await setMeta(META.extras, { profile: { ...old, publicName: "Private", payoutStatus: undefined }, recognition: null, fetchedAt: june, error: null });
    const fixture = mockPortal();
    fixture.failedProfile = true;
    const fresh = await getExtras(false, july);
    expect(fresh.recognition?.checkedAt).toBe(july);
    expect(fresh.recognition?.unavailable).toEqual([]);
    expect(fresh.profile?.publicName).toBe("");
    expect(fresh.error).toContain("Profile unavailable");
  });

  it("keeps only this profile’s cached subscriptions and backs off until manual refresh or retry", async () => {
    const fixture = mockPortal();
    const first = await getExtras(false, july);
    expect(first.profile?.verified).toBe(true); // MSRC's account verification, from /me/verified
    fixture.failedSubscriptions = true;
    const partial = await getExtras(true, july + 1000);
    expect(partial.profile?.subscriptions).toEqual(first.profile?.subscriptions);
    expect(partial.profile?.subscriptionsStale).toBe(true);
    expect(partial.fetchedAt).toBe(july);
    const pageCount = fixture.archiveCalls.length;
    expect((await getExtras(false, july + 2000)).attemptedAt).toBe(partial.attemptedAt);
    expect(fixture.archiveCalls).toHaveLength(pageCount);
    fixture.email = "different@example.com";
    expect((await getExtras(true, july + 3000)).profile?.subscriptions).toEqual([]);
    fixture.failedSubscriptions = false;
    const restored = await getExtras(false, july + 6 * 60_000);
    expect(restored.profile?.subscriptions).toHaveLength(1);
    expect(restored.error).toBeNull();
  });
});
