// Recognition lists and the researcher's profile: fetched rarely (twice a day
// or on demand), cached in IndexedDB meta, shown on their own pages.
import type { RecognitionData, RankRow } from "../core/recognition";
import { payoutProvider } from "../core/awards";
import { ackFromProfile, type Ack } from "../core/reportForm";
import type { RawObject } from "../shared/types";
import { getMeta, META, setMeta } from "../store/db";
import { apiFetch, gql } from "./api";
import { ALL_TIME_RANKS_QUERY, HONORABLE_MENTIONS_QUERY, LEADERBOARD_QUERY, LEADERBOARD_RANKS_BY_EVENT_QUERY } from "./queries";
import { API_ROOT } from "../shared/urls";
import { errorText } from "../shared/protocol";

export interface ProfileSummary {
  name: string;
  publicName: string;
  socialUrl: string | null;
  websites: string[];
  recognitionPreference: string | null;
  subscriptions: { type: string; delivery: string; digest: string }[];
  subscriptionsStale?: boolean;
  private: { email: string | null; location: string | null };
  /** Prefill for new reports: the portal's "Add my default acknowledgement" and anonymity preference. */
  reportDefaults: { ack: Ack | null; anonymous: boolean };
  /** Bounty payout provider by name (e.g. "Intigriti"); the payout e-mail is never kept. */
  payout: string | null;
  payoutStatus?: "selected" | "unset" | "unavailable";
  /** MSRC's account verification (`/me/verified`); null = not known. */
  verified?: boolean | null;
}

export interface Extras {
  recognition: RecognitionData | null;
  profile: ProfileSummary | null;
  fetchedAt: number;
  /** Last attempt, including a partial or failed refresh. */
  attemptedAt?: number;
  error: string | null;
}

const MAX_AGE_MS = 12 * 3_600_000;
const RETRY_AFTER_MS = 5 * 60_000;

type AllTimeRow = { rank: number; name?: string; displayName?: string; points?: number; accuracy?: number; impact?: number; volume?: number };

/** The all-time query aliases displayName as `name`; normalise it. */
export function normalizeAllTime(items: { year: number; quarter: number | null; product: string | null; leaderboardRanks: AllTimeRow[] }[]): RecognitionData["allTime"] {
  return items.map((t) => ({
    year: t.year,
    quarter: t.quarter,
    product: t.product,
    leaderboardRanks: t.leaderboardRanks.map(({ name, displayName, ...rest }) => ({ ...rest, displayName: String(displayName ?? name ?? "") }) as RankRow),
  }));
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** What the Profile page shows. Payment/identity ids and the payout e-mail are
 *  deliberately dropped; email and location are kept apart so the page can
 *  hide them by default. */
export function profileSummary(me: RawObject, subs: RawObject[], providers: RawObject[] = []): ProfileSummary {
  const ack = (me["acknowledgement"] ?? {}) as RawObject;
  const name = [str(me["givenName"]), str(me["surname"])].filter(Boolean).join(" ") || String(me["displayName"] ?? "");
  const location = [str(me["addressCity"]), str(me["addressCountry"])].filter(Boolean).join(", ") || null;
  const preference = str(me["recognitionPreference"]);
  const payout = payoutProvider(me, providers);
  return {
    name,
    // The portal's opt-in publishes the profile's preferred name. The report
    // acknowledgement and the account holder's legal name can be different.
    publicName: preference === "PreferedNameForPublicRecognition" ? str(me["displayName"]) ?? "" : "",
    socialUrl: str(ack["socialMediaUrl"]),
    websites: Array.isArray(me["websiteList"]) ? (me["websiteList"] as unknown[]).map(String).filter((u) => /^https:\/\//i.test(u)) : [],
    recognitionPreference: preference,
    subscriptions: subs.map((s) => ({ type: String(s["subscriptionTypeId"] ?? ""), delivery: String(s["deliveryMethod"] ?? ""), digest: String(s["digestType"] ?? "") })),
    private: { email: str(me["primaryEmail"]), location },
    reportDefaults: { ack: ackFromProfile(me), anonymous: me["anonymousSubmission"] === true },
    payout,
    payoutStatus: payout ? "selected" : str(me["preferredPaymentProviderId"]) ? "unavailable" : "unset",
  };
}

const getJson = (path: string): Promise<unknown> => apiFetch(API_ROOT + path, {}, path);

type Page<T> = { items: T[]; totalCount?: number };

/** Skip/take selects edition records, including for events. A row's rank can be tied. */
async function allPages<T>(read: (skip: number, take: number) => Promise<Page<T>>, key: (row: T) => string): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  while (true) {
    const page = await read(items.length, 50);
    if (!Array.isArray(page.items)) throw new Error("Missing list data");
    for (const item of page.items) {
      const id = key(item);
      if (seen.has(id)) throw new Error("Repeated edition in paginated response");
      seen.add(id);
      items.push(item);
    }
    if (typeof page.totalCount === "number" && items.length >= page.totalCount) return items;
    if (page.items.length === 0) {
      if (typeof page.totalCount === "number") throw new Error("Incomplete list");
      return items;
    }
  }
}

type Annual = RecognitionData["leaderboards"][number] & { id: string };
type Archive = Parameters<typeof normalizeAllTime>[0][number] & { id: string };
type Mentions = RecognitionData["honorableMentions"];

function annualLists(year: number): Promise<Annual[]> {
  return allPages(async (skip, take) => {
    const data = await gql<{ leaderboard: Page<Annual> }>(LEADERBOARD_QUERY, { year, skip, take }, "leaderboard", "public");
    return data.leaderboard;
  }, (table) => table.id);
}

async function mentionsFor(year: number): Promise<Mentions> {
  const data = await gql<{ honorableMentions: Mentions | Mentions[number] | null }>(HONORABLE_MENTIONS_QUERY, { year }, "honourable mentions", "public");
  if (!data.honorableMentions) throw new Error("Missing mention edition");
  const groups = Array.isArray(data.honorableMentions) ? data.honorableMentions : [data.honorableMentions];
  if (groups.some((group) => group.year !== year || !Array.isArray(group.researchers))) throw new Error("Invalid mention edition");
  return groups;
}

async function archiveLists(): Promise<RecognitionData["allTime"]> {
  const tables = await allPages(async (skip, take) => {
    const data = await gql<{ leaderboardAllTimeRanks: Page<Archive> }>(ALL_TIME_RANKS_QUERY, { skip, take }, "historical rankings", "public");
    return data.leaderboardAllTimeRanks;
  }, (table) => table.id);
  return normalizeAllTime(tables);
}

type EventTable = NonNullable<RecognitionData["events"]>[number];

async function eventLists(event: string): Promise<EventTable[]> {
  const editions = await allPages(async (skip, take) => {
    const data = await gql<{ leaderboardRanksByEvent: Page<{ year: number; leaderboardRanks: RankRow[] }> }>(
      LEADERBOARD_RANKS_BY_EVENT_QUERY, { leaderboardEvent: event, skip, take }, "event leaderboard", "public",
    );
    return data.leaderboardRanksByEvent;
  }, (table) => String(table.year));
  const ranks = editions.flatMap((table) => table.leaderboardRanks);
  return ranks.length ? [{ event, leaderboardRanks: ranks }] : [];
}

const FIRST_EDITION = 2026; // First dollar leaderboard and first Special Mentions fiscal year.

function yearsThrough(last: number): number[] {
  return Array.from({ length: Math.max(0, last - FIRST_EDITION + 1) }, (_, i) => last - i);
}

function mentionFiscalYear(date: Date): number {
  return date.getUTCFullYear() + Number(date.getUTCMonth() >= 6);
}

async function fetchRecognition(now: number, cached: RecognitionData | null): Promise<RecognitionData> {
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const fiscalYear = mentionFiscalYear(date);
  const unavailable: string[] = [];

  async function recover<T>(label: string, request: Promise<T>, fallback: T): Promise<T> {
    try {
      return await request;
    } catch {
      unavailable.push(label);
      return fallback;
    }
  }

  const annual = yearsThrough(year).map((edition) => recover(
    `Leaderboards ${edition}`, annualLists(edition), cached?.leaderboards.filter((t) => t.year === edition) ?? [],
  ));
  const mentions = yearsThrough(fiscalYear).map((edition) => recover(
    `Special Mentions FY${edition}`, mentionsFor(edition), cached?.honorableMentions.filter((t) => t?.year === edition) ?? [],
  ));
  // The portal publishes named events. Its currently shipped event enum contains
  // the 2026 edition; a calendar-year rollover doesn't create a new event.
  const event = "ZDQ_LEADERBOARD2026";
  const [leaderboards, honorableMentions, allTime, events] = await Promise.all([
    Promise.all(annual),
    Promise.all(mentions),
    recover("Historical rankings", archiveLists(), cached?.allTime ?? []),
    recover("Zero Day Quest 2026", eventLists(event), cached?.events?.filter((t) => t.event === event) ?? []),
  ]);
  return {
    year, leaderboards: leaderboards.flat(), honorableMentions: honorableMentions.flat(), allTime, events,
    checkedAt: unavailable.length ? cached?.checkedAt ?? 0 : now,
    unavailable: unavailable.sort(),
  };
}

async function refreshExtras(now: number, cached: Extras | undefined): Promise<Extras> {
  const [recognition, [account, subs, directory, verified]] = await Promise.all([
    fetchRecognition(now, cached?.recognition ?? null),
    Promise.allSettled([getJson("/me"), getJson("/me/subscriptions"), getJson("/portal/v2.0/paymentProvider/"), getJson("/me/verified")]),
  ]);
  const errors: string[] = [];
  if (recognition.unavailable?.length) errors.push(`Couldn’t refresh ${recognition.unavailable.join(", ")}.`);
  let profile = cached?.profile ?? null;
  if (account.status === "fulfilled") {
    const rows = (value: unknown): RawObject[] => Array.isArray(value) ? value : ((value as { value?: RawObject[] } | null)?.value ?? []);
    profile = profileSummary(account.value as RawObject, subs.status === "fulfilled" ? rows(subs.value) : [], directory.status === "fulfilled" ? rows(directory.value) : []);
    profile.verified = verified.status === "fulfilled" && typeof verified.value === "boolean" ? verified.value : (cached?.profile?.verified ?? null);
    if (subs.status === "rejected") {
      errors.push("Couldn’t refresh profile subscriptions.");
      profile.subscriptionsStale = true;
      const previous = cached?.profile;
      if (profile.private.email && previous?.private.email?.toLowerCase() === profile.private.email.toLowerCase()) {
        profile.subscriptions = previous.subscriptions;
      }
    }
    if (directory.status === "rejected" && profile.payoutStatus === "unavailable") errors.push("Couldn’t refresh the payout provider.");
  } else {
    errors.push(`Profile unavailable: ${errorText(account.reason)}`);
    // A pre-upgrade profile may have populated publicName from a private field.
    if (profile && !profile.payoutStatus) profile = { ...profile, publicName: "", payoutStatus: profile.payout ? "selected" : "unavailable" };
  }

  const result: Extras = {
    recognition, profile,
    fetchedAt: errors.length ? cached?.fetchedAt ?? 0 : now,
    attemptedAt: now,
    error: errors.length ? errors.join(" ") : null,
  };
  await setMeta(META.extras, result);
  return result;
}

let inFlight: Promise<Extras> | null = null;

export async function getExtras(force = false, now = Date.now()): Promise<Extras> {
  const cached = await getMeta<Extras>(META.extras);
  const today = new Date(now);
  if (!force && cached?.attemptedAt && cached.recognition?.year === today.getUTCFullYear() &&
      mentionFiscalYear(new Date(cached.attemptedAt)) === mentionFiscalYear(today) &&
      now - cached.attemptedAt < (cached.error ? RETRY_AFTER_MS : MAX_AGE_MS)) return cached;
  // Opening Profile and Recognition together should perform a single refresh,
  // including when both routes force a fetch.
  inFlight ??= refreshExtras(now, cached).finally(() => { inFlight = null; });
  return inFlight;
}
