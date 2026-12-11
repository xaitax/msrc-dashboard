// Where the researcher's opted-in public name appears in a published edition.

export interface RankRow {
  rank: number;
  displayName: string;
  points?: number;
  accuracy?: number;
  impact?: number;
  volume?: number;
}

export interface RecognitionData {
  year: number;
  /** Last complete check of public sources. Older stored records have no coverage metadata. */
  checkedAt?: number;
  unavailable?: string[];
  leaderboards: { bountyProgram: string; period: string; year: number; leaderboardRanks: RankRow[] }[];
  honorableMentions: { year: number; researchers: { displayName: string }[] }[];
  allTime: { year: number; quarter: number | null; product: string | null; leaderboardRanks: RankRow[] }[];
  events?: { event: string; leaderboardRanks: RankRow[] }[];
}

function normalizeName(name: string): string {
  return String(name ?? "").normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function nameMatcher(publicName: string): (displayName: string) => boolean {
  const name = normalizeName(publicName);
  if (!name || name === "anonymous") return () => false;
  return (displayName) => normalizeName(displayName) === name;
}

/** "ZDQ_LEADERBOARD2026" → "Zero Day Quest 2026". */
export function eventLabel(e: string): string {
  const m = /^ZDQ_LEADERBOARD(\d{4})$/.exec(e);
  return m ? `Zero Day Quest ${m[1]}` : e;
}

const PROGRAM_NAMES: Record<string, string> = { M365: "Microsoft 365", XBOX: "Xbox", DOTNET: ".NET" };

/** "EDGE_ON_CHROMIUM" → "Edge on Chromium", "M365" → "Microsoft 365", "ALL" → "All programs". */
export function programLabel(p: string): string {
  if (p === "ALL") return "All programs";
  const named = PROGRAM_NAMES[p];
  if (named) return named;
  return p
    .toLowerCase()
    .split("_")
    .map((w, i) => (i > 0 && ["on", "and", "of", "for"].includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ")
    .replace("Microsoft365", "Microsoft 365")
    .replace("Dynamics365", "Dynamics 365")
    .replace("Hyper V", "Hyper-V")
    .replace("Wip", "WIP")
    .replace("Dev Ops", "DevOps");
}

type PublicRow = Omit<RankRow, "rank"> & { rank?: number };
export type Edition = {
  id: string;
  year: number;
  title: string;
  period: string;
  fiscalEdition?: boolean;
  category: string;
  rows: PublicRow[];
  /** An exact public label can be shared by several researchers, even in a single edition. */
  nameMatch?: { name: string; rows: PublicRow[] };
  mention?: boolean;
};

/** Keys identify the source table independently of its current order or a researcher's name. */
export function publicEditions(data: RecognitionData | null, name: string): Edition[] {
  if (!data) return [];
  const editions: Edition[] = [];
  for (const table of data.leaderboards) {
    const program = table.bountyProgram;
    const period = programLabel(table.period);
    editions.push({
      id: ["leaderboard", table.year, table.period, program].join("/"), year: table.year,
      title: program === "ALL" ? "Most Valuable Researchers" : programLabel(program) + " leaderboard",
      period: period + " " + table.year, fiscalEdition: table.period === "ANNUAL",
      category: "Bounty leaderboards", rows: table.leaderboardRanks,
    });
  }
  for (const table of data.allTime) {
    const { year, product, quarter } = table;
    // MSRC's archive encodes annual editions as 0 or a fractional quarter.
    const annual = quarter !== null && (quarter === 0 || !Number.isInteger(quarter));
    const title = annual ? "Annual ranking" : quarter ? "Quarterly ranking" : "Historical ranking";
    editions.push({
      id: ["archive", year, quarter ?? "", product ?? ""].join("/"), year,
      title: title + (product ? " · " + programLabel(product) : ""),
      period: annual ? "Annual " + year : quarter ? "Q" + quarter + " " + year : String(year),
      fiscalEdition: annual, category: "Historical rankings", rows: table.leaderboardRanks,
    });
  }
  for (const table of data.honorableMentions) {
    editions.push({
      id: "mentions/" + table.year, year: table.year, title: "Special Mentions", period: "FY" + table.year,
      category: "Honourable mentions", rows: table.researchers, mention: true, fiscalEdition: true,
    });
  }
  for (const table of data.events ?? []) {
    const year = Number(table.event.match(/\d{4}$/)?.[0]) || data.year;
    editions.push({ id: "event/" + table.event, year, title: eventLabel(table.event), period: "", category: "Events", rows: table.leaderboardRanks });
  }
  const matches = nameMatcher(name);
  for (const edition of editions) {
    const rows = edition.rows.filter(row => matches(row.displayName));
    if (rows.length) edition.nameMatch = { name: name.trim(), rows };
  }
  return editions.sort((a, b) => b.year - a.year || a.category.localeCompare(b.category) || b.period.localeCompare(a.period) || a.title.localeCompare(b.title));
}
