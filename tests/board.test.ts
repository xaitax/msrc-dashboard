import { describe, expect, it } from "vitest";
import { boardColumns, compareCases, sinceStrip } from "../src/dashboard/board";
import { publicEditions } from "../src/core/recognition";
import { buildView, groupFeed } from "../src/dashboard/data";
import type { AppState } from "../src/shared/protocol";
import type { ChangeEvent } from "../src/shared/types";
import { caseRec, msg } from "./helpers";

const STATE: AppState = { auth: "ok", lastSyncAt: 1, lastError: null, syncing: false, baselineDone: true, progress: null, sessionExpiresAt: null, sessionStartedAt: null, lastSessionLengthMs: null };
let n = 0;
const ev = (rn: string, at: string, p: Partial<ChangeEvent> = {}): ChangeEvent => {
  n += 1;
  return { key: `k${n}`, reportNumber: rn, ticketNumber: rn.replace("VULN-", "1"), type: "msrc_message", summary: `s${n}`, occurredAt: new Date(at).toISOString(), detectedAt: new Date(at).toISOString(), seen: false, own: false, ...p };
};

describe("sinceStrip", () => {
  it("provides the full list so the strip can fill its available columns", () => {
    const events = [1, 2, 3, 4, 5, 6, 7].map((i) => ev(`VULN-${i}`, `2026-11-0${i}T09:00`));
    const strip = sinceStrip(events);
    expect(strip.entries.map(({ event }) => event)).toEqual(events.slice().reverse());
    expect(strip.total).toBe(7);
  });

  it("keeps recent updates in the same order when they are marked seen", () => {
    const older = ev("VULN-1", "2026-11-01T09:00");
    const newer = ev("VULN-2", "2026-11-02T09:00", { seen: true });
    const events = [older, newer];
    const before = sinceStrip(events);
    const after = sinceStrip(events.map((event) => ({ ...event, seen: true })));
    expect(before.entries.map(({ event }) => event.key)).toEqual([newer.key, older.key]);
    expect(after.entries.map(({ event }) => event.key)).toEqual([newer.key, older.key]);
    expect(after.total).toBe(0);
  });

  it("reserves a single slot per case and keeps its unseen indicator", () => {
    const summary = "Bounty review started";
    const latest = ev("VULN-1", "2026-11-11T10:45:51", { summary, seen: true });
    const other = ev("VULN-2", "2026-11-11T10:45:37", { summary });
    const repeated = ev("VULN-1", "2026-11-11T10:45:15", { summary: "MSRC replied" });
    const earlier = ev("VULN-1", "2026-11-11T10:44:58", { summary: "Status changed" });
    const strip = sinceStrip([repeated, earlier, other, latest]);
    expect(strip.entries).toEqual([
      { event: latest, unseen: true },
      { event: other, unseen: true },
    ]);
    expect(strip.total).toBe(3);
  });

  it.each([
    { scenario: "a simultaneous flag arrives first", flagFirst: true, later: false },
    { scenario: "a simultaneous reply arrives first", flagFirst: false, later: false },
    { scenario: "the flag is one millisecond newer", flagFirst: false, later: true },
  ])("uses the same headline on the board and strip when $scenario", ({ flagFirst, later }) => {
    const at = "2026-11-11T10:45:00.000Z";
    const reply = ev("VULN-1", at, { summary: "MSRC replied", seen: true });
    const flag = ev("VULN-1", later ? "2026-11-11T10:45:00.001Z" : at, { type: "field_changed", field: "isFlagged", newValue: true });
    const events = flagFirst ? [flag, reply] : [reply, flag];
    const view = buildView([caseRec("VULN-1", null)], [], events, STATE);
    const selected = later ? flag : reply;
    expect(view.rows[0]!.lastChange?.key).toBe(selected.key);
    const [preview] = sinceStrip(view.events).entries;
    expect(preview?.event.key).toBe(selected.key);
    expect(preview?.unseen).toBe(true);
    const fullActivity = groupFeed(view.events, new Date(at), null)[0]!.events;
    expect(fullActivity.map((event) => event.key)).toEqual((later ? [flag, reply] : events).map((event) => event.key));
  });
});

describe("boardColumns", () => {
  const cases = [
    caseRec("VULN-1", { status: "DEVELOP", title: "a" }, { list: { status: "DEVELOP", ticketNumber: "1" } }),
    caseRec("VULN-2", { status: "DEVELOP", title: "b" }, { list: { status: "DEVELOP", ticketNumber: "2" } }),
    caseRec("VULN-3", { status: "REVIEW_REPRO", title: "c" }, { list: { status: "REVIEW_REPRO", ticketNumber: "3" } }),
    caseRec("VULN-4", { status: "COMPLETE_DUPLICATE", title: "d" }, { list: { status: "COMPLETE_DUPLICATE", ticketNumber: "4" } }),
  ];
  const messages = [
    msg({ reportNumber: "VULN-1", createdOn: "2026-11-01T00:00:00Z", senderName: "Researcher" }),
    msg({ reportNumber: "VULN-2", createdOn: "2026-10-01T00:00:00Z", senderName: "MSRC" }),
  ];
  const v = buildView(cases, messages, [], STATE);
  const b = boardColumns(v.rows);
  it("puts open cases in their stage column, omitting empty New, and closed ones apart", () => {
    expect(b.columns.map((c) => [c.key, c.rows.map((r) => r.reportNumber)])).toEqual([
      ["review", ["VULN-3"]],
      ["develop", ["VULN-1", "VULN-2"]],
      ["prerelease", []],
    ]);
    expect(b.closed.map((r) => r.reportNumber)).toEqual(["VULN-4"]);
  });

  it("sorts cases by their first Unicode tag, with untagged cases last", () => {
    const tagged = buildView(cases, messages, [], STATE, {}, [], {}, new Date(), [
      { reportNumber: "VULN-1", note: "", tags: ["Zeta Service"] },
      { reportNumber: "VULN-2", note: "", tags: ["Áudio"] },
    ]);
    const sorted = boardColumns(tagged.rows, "tag");
    expect(sorted.columns.find((c) => c.key === "develop")!.rows.map((r) => r.reportNumber)).toEqual(["VULN-2", "VULN-1"]);
    expect(sorted.closed[0]!.annotation.tags).toEqual([]);
  });
});

describe("public recognition editions", () => {
  const data = {
    year: 2026,
    leaderboards: [
      { bountyProgram: "ALL", period: "ANNUAL", year: 2026, leaderboardRanks: [{ rank: 1, displayName: "Someone" }, { rank: 2, displayName: "Jane Researcher (@janer)" }] },
      { bountyProgram: "EDGE_ON_CHROMIUM", period: "ANNUAL", year: 2026, leaderboardRanks: [{ rank: 1, displayName: "Jane" }] },
    ],
    honorableMentions: [{ year: 2026, researchers: [{ displayName: "Other" }, { displayName: " jane   researcher (@JANER) " }] }],
    allTime: [{ year: 2026, quarter: 2, product: "EDGE", leaderboardRanks: [{ rank: 40, displayName: "Jane Researcher (@janer)" }] }],
  };
  it("matches the published name and retains the exact product and period", () => {
    const matches = publicEditions(data, "Jane Researcher (@janer)").filter((e) => e.nameMatch);
    expect(matches).toHaveLength(3);
    expect(matches.map((e) => [e.id, e.nameMatch?.rows[0]?.rank, e.rows.length])).toEqual(expect.arrayContaining([
      ["leaderboard/2026/ANNUAL/ALL", 2, 2], ["mentions/2026", undefined, 2], ["archive/2026/2/EDGE", 40, 1],
    ]));
  });
  it("finds nothing for an empty name", () => {
    expect(publicEditions(data, "").some((e) => e.nameMatch)).toBe(false);
  });
  it("keeps both exact namesakes together, excluding substring and anonymous matches", () => {
    const sameName = [{ rank: 1, displayName: "Ana Lo" }, { rank: 2, displayName: "Ana Lo" }, { rank: 3, displayName: "Anonymous" }];
    const sample = { ...data, leaderboards: [{ ...data.leaderboards[0]!, leaderboardRanks: sameName }] };
    for (const name of ["Ana", "Anonymous"]) expect(publicEditions(sample, name).some((e) => e.nameMatch)).toBe(false);
    const matches = publicEditions(sample, "Ana Lo").flatMap(e => e.nameMatch?.rows ?? []);
    expect(matches).toEqual(sameName.slice(0, 2));
  });
  it("preserves a tied published rank and counts the full edition", () => {
    const tied = [{ rank: 1, displayName: "Other" }, { rank: 1, displayName: "A. Sample" }, { rank: 3, displayName: "Third" }];
    const sample = { ...data, allTime: [{ year: 2025, quarter: 4, product: null, leaderboardRanks: tied }] };
    const edition = publicEditions(sample, "A. Sample").find((e) => e.id === "archive/2025/4/");
    expect(edition?.nameMatch?.rows[0]?.rank).toBe(1);
    expect(edition?.rows).toHaveLength(3);
  });
});

describe("public event editions", () => {
  it("finds the published name on an event leaderboard", () => {
    const data = { year: 2026, leaderboards: [], honorableMentions: [], allTime: [], events: [{ event: "ZDQ_LEADERBOARD2026", leaderboardRanks: [{ rank: 4, displayName: "Jane Researcher (@janer)" }] }] };
    const entries = publicEditions(data, "Jane Researcher (@janer)");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: "event/ZDQ_LEADERBOARD2026", nameMatch: { rows: [{ rank: 4 }] } });
    expect(entries[0]?.rows).toHaveLength(1);
  });
});

describe("MSRC archive periods", () => {
  it.each([
    [2.5, "Annual ranking", "Annual 2023", true, "archive/2023/2.5/"],
    [0, "Annual ranking", "Annual 2023", true, "archive/2023/0/"],
    [2, "Quarterly ranking", "Q2 2023", false, "archive/2023/2/"],
    [null, "Historical ranking", "2023", false, "archive/2023//"],
  ] as const)("labels period %s and preserves its source link", (quarter, title, period, fiscalEdition, id) => {
    const data = { year: 2023, allTime: [{ year: 2023, quarter, product: null, leaderboardRanks: [] }], leaderboards: [], honorableMentions: [] };
    expect(publicEditions(data, "")[0]).toMatchObject({ title, period, fiscalEdition, id });
  });
});

import { caseViewCounts, inCaseView } from "../src/dashboard/board";

describe("case views (the portal's summary tiles)", () => {
  it("uses current report statuses, flags and message counts independently of local activity", () => {
    const cases = [
      caseRec("VULN-1", { status: "NEW", statusReason: "ADDITIONAL_INFORMATION_NEEDED", isFlagged: true, unreadMessageCount: 3 },
        { list: { status: "CLOSED", statusReason: null, unreadMessageCount: 0, raw: { isFlagged: false } } }),
      caseRec("VULN-2", null, { list: { status: "PRE_RELEASE_DUPLICATE", unreadMessageCount: 2, raw: { isFlagged: true } } }),
      caseRec("VULN-3", null, { list: { status: "UNKNOWN" } }),
    ];
    const v = buildView(cases, [], [ev("VULN-1", "2026-12-11T08:30Z")], STATE);
    const filtered = (key: Parameters<typeof inCaseView>[1]) => v.rows.filter(r => inCaseView(r, key, now)).map(r => r.reportNumber);
    expect(filtered("attention")).toEqual([]);
    expect(filtered("pending")).toEqual(["VULN-3"]);
    expect(filtered("closed")).toEqual(["VULN-1"]);
    expect(filtered("developing")).toEqual(["VULN-2"]);
    expect(filtered("flagged")).toEqual(["VULN-2"]);
    expect(filtered("unread")).toEqual(["VULN-2"]);
    expect(v.unseen).toBe(1);
  });

  it("sorts portal dates separately from local events and ranks zero points before unknown", () => {
    const v = buildView([
      caseRec("VULN-1", null, { list: { createdOn: "2026-11-01", lastActivityOn: "2026-11-02" } }),
      caseRec("VULN-2", null, { list: { createdOn: "2026-10-01", lastActivityOn: "2026-12-10", raw: { casePoint: 0 } } }),
    ], [], [ev("VULN-1", "2026-12-11T08:30Z")], STATE);
    const first = (key: Parameters<typeof compareCases>[2]) => [...v.rows].sort((a,b) => compareCases(a,b,key))[0]?.reportNumber;
    expect(first("created")).toBe("VULN-1");
    expect(first("recent")).toBe("VULN-1");
    expect(first("modified")).toBe("VULN-2");
    expect(first("points")).toBe("VULN-2");
  });
  const now = Date.parse("2026-12-11T10:00:00Z");
  const view = buildView(
    [
      caseRec("VULN-1", { status: "REVIEW_REPRO", statusReason: "ADDITIONAL_INFORMATION_NEEDED" }, { list: { status: "REVIEW_REPRO", statusReason: "ADDITIONAL_INFORMATION_NEEDED", lastActivityOn: "2026-11-01T00:00:00Z" } }),
      caseRec("VULN-2", { status: "DEVELOP" }, { list: { status: "DEVELOP", lastActivityOn: "2026-12-09T00:00:00Z" } }),
      caseRec("VULN-3", { status: "COMPLETE" }, { list: { status: "COMPLETE", lastActivityOn: "2026-12-10T00:00:00Z" } }),
      caseRec("VULN-4", { status: "COMPLETE" }, { list: { status: "COMPLETE", lastActivityOn: "2026-06-01T00:00:00Z" } }),
    ],
    [], [], STATE,
  );
  const ids = (v: Parameters<typeof inCaseView>[1]) => view.rows.filter((r) => inCaseView(r, v, now)).map((r) => r.reportNumber).sort();

  it("needs attention = MSRC asked for information; recent = 7 days; active = open", () => {
    expect(ids("attention")).toEqual(["VULN-1"]);
    expect(ids("recent")).toEqual(["VULN-2", "VULN-3"]);
    expect(ids("active")).toEqual(["VULN-1", "VULN-2"]);
    expect(ids("all")).toHaveLength(4);
    expect(caseViewCounts(view.rows, now)).toEqual({ attention: 1, recent: 2, active: 2, pending: 0, reviewing: 1, developing: 1, closed: 2, unread: 0, flagged: 0 });
  });
});
