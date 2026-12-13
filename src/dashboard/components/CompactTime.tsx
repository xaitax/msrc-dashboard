import { dayLabel, shortWhen } from "../format";

export function CompactDate({ at }: { at: string }) {
  const date = new Date(at);
  if (!Number.isFinite(date.getTime())) return <span class="compact-date">—</span>;
  const now = new Date();
  let label: string;
  if (date <= now && dayLabel(date, now) === "Today") {
    const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
    label = minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
  } else {
    label = shortWhen(at, now);
  }
  return <time class="compact-date" dateTime={at} title={date.toLocaleString()}>{label}</time>;
}
