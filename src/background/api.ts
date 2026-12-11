// MSRC API client for the service worker. Requests carry a Bearer token
// minted by auth.ts; the DNR rule rewrites Origin so the API accepts them.
// The service worker only reads. Report writes (drafts, attachments, submit)
// run in the dashboard page via src/dashboard/reportApi.ts.
import { isCveId, isGuid, isVulnId } from "../shared/ids";
import type { FileRecord, RawObject, ReportDetail, ReportListEntry, ReportListItem, ThreadMessage, VulnId } from "../shared/types";
import { getAccessToken, invalidateAccessToken } from "./auth";
import { DETAIL_QUERY, LIST_QUERY } from "./queries";
import type { SyncApi } from "./sync";
import { API_ROOT, GRAPHQL_URL } from "../shared/urls";

export { API_ROOT };
const GRAPHQL = GRAPHQL_URL;
/** Microsoft's public Security Update Guide: same host, no login, no token sent. */
const SUG = `${API_ROOT}/sug/v2.0`;
const SUG_MAX_PAGES = 20;
/** Chrome stops a service worker whose fetch hangs ~30 s; give up before that. */
const SUG_TIMEOUT_MS = 20_000;

async function publicGet(url: string, what: string): Promise<unknown> {
  const r = await fetch(url, { credentials: "omit", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(SUG_TIMEOUT_MS) });
  if (!r.ok) throw new ApiError(r.status, what);
  return r.json();
}

export async function fetchPublicCve(cve: string): Promise<RawObject | null> {
  if (!isCveId(cve)) return null;
  const filter = encodeURIComponent(`cveNumber eq '${cve}'`);
  const data = (await publicGet(`${SUG}/en-US/vulnerability?$filter=${filter}`, `public ${cve}`)) as { value?: RawObject[] };
  if (!Array.isArray(data.value)) throw new Error(`Invalid public advisory response for ${cve}`);
  return data.value.find((record) => record?.["cveNumber"] === cve) ?? null;
}
const LIST_PAGE = 50;
const FILE_PAGE = 50;
const FILE_MAX_PAGES = 20;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    what: string,
  ) {
    super(`${what}: HTTP ${status}`);
    this.name = "ApiError";
  }
}

export async function apiFetch(url: string, init: RequestInit = {}, what = url): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken();
    const resp = await fetch(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (resp.status === 401 && attempt === 0) {
      await invalidateAccessToken(); // stale token — mint once more
      continue;
    }
    if (!resp.ok) throw new ApiError(resp.status, what);
    return resp.json();
  }
  throw new ApiError(401, what);
}

export async function gql<T>(query: string, variables: Record<string, unknown>, what: string, access: "account" | "public" = "account"): Promise<T> {
  const init: RequestInit = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) };
  let payload: unknown;
  if (access === "public") {
    const resp = await fetch(GRAPHQL, { ...init, credentials: "omit", signal: AbortSignal.timeout(20_000) });
    if (!resp.ok) throw new ApiError(resp.status, what);
    payload = await resp.json();
  } else {
    payload = await apiFetch(GRAPHQL, init, what);
  }
  const r = payload as {
    data?: T;
    errors?: { message: string }[];
  };
  if (r.errors?.length) throw new Error(`${what}: ${r.errors[0]!.message}`);
  if (!r.data) throw new Error(`${what}: empty response`);
  return r.data;
}

const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : typeof v === "number" ? String(v) : null);

export function normalizeListItem(raw: RawObject): ReportListItem | null {
  const reportNumber = raw["reportNumber"];
  if (!isVulnId(reportNumber)) return null;
  return {
    id: String(raw["id"] ?? ""),
    reportNumber,
    ticketNumber: str(raw["ticketNumber"]),
    externalId: str(raw["externalId"]),
    title: String(raw["title"] ?? ""),
    status: str(raw["status"]),
    statusReason: str(raw["statusReason"]),
    severity: str(raw["severity"]),
    securityImpact: str(raw["securityImpact"]),
    createdOn: str(raw["createdOn"]),
    lastActivityOn: str(raw["lastActivityOn"]),
    unreadMessageCount: typeof raw["unreadMessageCount"] === "number" ? (raw["unreadMessageCount"] as number) : null,
    bountyStatus: str((raw["bounty"] as RawObject | null | undefined)?.["status"]),
    raw,
  };
}

export function normalizeMessage(raw: RawObject): ThreadMessage | null {
  const reportNumber = raw["reportNumber"];
  const id = str(raw["id"]);
  if (!isVulnId(reportNumber) || !id) return null;
  return {
    id,
    reportNumber,
    senderName: String(raw["senderName"] ?? ""),
    createdOn: String(raw["createdOn"] ?? ""),
    body: String(raw["body"] ?? ""),
    raw,
  };
}

export function normalizeFile(raw: RawObject): FileRecord | null {
  const id = str(raw["id"]);
  if (!id) return null;
  return {
    id,
    name: String(raw["name"] ?? raw["fileName"] ?? raw["displayName"] ?? id),
    createdOn: str(raw["createdOn"]),
    raw,
  };
}

export const msrcApi: SyncApi = {
  async listReports() {
    const out: ReportListEntry[] = [];
    const seen = new Set<string>();
    let skip = 0;
    while (true) {
      const { vulnerabilityReports: page } = await gql<{
        vulnerabilityReports: { items: RawObject[]; totalCount: number; pageInfo: { hasNextPage: boolean } };
      }>(LIST_QUERY, { skip, take: LIST_PAGE }, "list reports");
      if (!Array.isArray(page?.items) || typeof page.pageInfo?.hasNextPage !== "boolean" || !Number.isSafeInteger(page.totalCount) || page.totalCount < 0) {
        throw new Error("MSRC returned incomplete report pagination information.");
      }
      for (const raw of page.items) {
        let item: ReportListEntry | null = normalizeListItem(raw);
        if (!item && raw["status"] === "DRAFT" && isGuid(raw["id"])) {
          item = { status: "DRAFT", reportNumber: null, id: raw["id"], title: String(raw["title"] ?? ""), createdOn: str(raw["createdOn"]), lastActivityOn: str(raw["lastActivityOn"]) };
        }
        if (!item) throw new Error("MSRC returned a report without a valid report number.");
        const key = item.reportNumber ?? item.id;
        if (seen.has(key)) throw new Error("The MSRC report list changed during sync. It will be checked again.");
        seen.add(key);
        out.push(item);
      }
      skip += page.items.length;
      if (!page.pageInfo.hasNextPage && skip === page.totalCount) return out;
      if (!page.pageInfo.hasNextPage || !page.items.length || skip >= page.totalCount) {
        throw new Error("MSRC returned an incomplete report list. It will be checked again.");
      }
    }
  },

  async getReportDetail(rn: VulnId) {
    if (!isVulnId(rn)) return null;
    const d = await gql<{ vulnerabilityReports: { items: RawObject[] } }>(DETAIL_QUERY, { vulnNumber: rn }, `report ${rn}`);
    const item = d.vulnerabilityReports.items?.[0];
    return item && isVulnId(item["reportNumber"]) ? (item as ReportDetail) : null;
  },

  async messagesNewestFirst(skip: number) {
    const url = `${API_ROOT}/message?$orderBy=createdOn%20desc&$filter=${encodeURIComponent("conversationId eq null")}&$top=100&$skip=${Math.max(0, Math.floor(skip))}`;
    const d = (await apiFetch(url, {}, "messages")) as { value?: RawObject[] };
    return (d.value ?? []).map(normalizeMessage).filter((m): m is ThreadMessage => m !== null);
  },

  async listNotifications() {
    const out: RawObject[] = [];
    for (let skip = 0; skip < 2000; skip += 100) {
      const url = API_ROOT + "/portal/v2.0/notification?$orderBy=createdOn%20desc&$top=100&$skip=" + skip;
      const d = (await apiFetch(url, {}, "notifications")) as { value?: RawObject[] };
      out.push(...(d.value ?? []));
      if ((d.value ?? []).length < 100) break;
    }
    return out;
  },

  async listFiles(reportNumber: VulnId) {
    if (!isVulnId(reportNumber)) return [];
    // The portal's Activity feed queries reportId. objectId finds the files
    // attached at submission but misses later uploads on the same report.
    const path = `${API_ROOT}/portal/v2.0/file`;
    let url: string | null = `${path}?$filter=${encodeURIComponent(`reportId eq '${reportNumber}'`)}&$orderBy=createdOn%20desc&$top=${FILE_PAGE}`;
    const seenPages = new Set<string>();
    const files = new Map<string, FileRecord>();
    for (let page = 0; url && page < FILE_MAX_PAGES; page++) {
      if (seenPages.has(url)) throw new Error(`files ${reportNumber}: pagination loop`);
      seenPages.add(url);
      const d = (await apiFetch(url, {}, `files ${reportNumber}`)) as { value?: RawObject[]; "@odata.nextLink"?: unknown };
      for (const raw of d.value ?? []) {
        if (raw["reportId"] !== reportNumber) continue;
        const file = normalizeFile(raw);
        if (file) files.set(file.id, file);
      }
      const next = d["@odata.nextLink"];
      if (typeof next !== "string" || !next) return [...files.values()];
      const parsed = new URL(next, path);
      if (parsed.origin !== new URL(path).origin || parsed.pathname !== "/portal/v2.0/file") throw new Error(`files ${reportNumber}: invalid pagination URL`);
      url = parsed.href;
    }
    throw new Error(`files ${reportNumber}: too many pages`);
  },

  /** Every public CVE credit since `sinceIso` (all researchers; filtered locally). */
  async publicCredits(sinceIso: string) {
    const since = new Date(sinceIso).toISOString().replace(/\.\d{3}Z$/, "Z");
    let url: string | null = `${SUG}/en-US/acknowledgement?$filter=${encodeURIComponent(`releaseDate gt ${since}`)}`;
    const out: RawObject[] = [];
    for (let page = 0; url && page < SUG_MAX_PAGES; page++) {
      const d = (await publicGet(url, "public acknowledgements")) as { value?: RawObject[]; "@odata.nextLink"?: unknown };
      out.push(...(d.value ?? []));
      const next = d["@odata.nextLink"];
      url = typeof next === "string" && next.startsWith(`${SUG}/`) ? next : null;
    }
    return out;
  },

  publicCve: fetchPublicCve,
};
