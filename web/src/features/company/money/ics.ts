import type { RadarItem } from "./api";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** iCalendar (RFC 5545): one all-day event per upcoming expiry with a 30-day reminder. Pure: `now` is injectable for tests. */
export function buildIcs(items: { id: string | number; date: string; title: string }[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const ev = items.map(
    (i) =>
      `BEGIN:VEVENT\r\nUID:pq-${i.id}-${i.date}@proqatar\r\nDTSTAMP:${stamp}\r\nDTSTART;VALUE=DATE:${i.date.replace(/-/g, "")}\r\nSUMMARY:${esc(i.title)}\r\nBEGIN:VALARM\r\nTRIGGER:-P30D\r\nACTION:DISPLAY\r\nDESCRIPTION:${esc(i.title)}\r\nEND:VALARM\r\nEND:VEVENT`,
  );
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ProQatar//Expiry Radar//EN\r\n${ev.join("\r\n")}${ev.length ? "\r\n" : ""}END:VCALENDAR\r\n`;
}
/** Upcoming expiries (today..maxDays) as calendar entries. */
export function icsItems(radar: RadarItem[], name: (i: RadarItem) => string, maxDays = 180) {
  return radar.filter((i) => i.days_left >= 0 && i.days_left <= maxDays).map((i) => ({ id: i.document_id, date: i.expiry_date, title: name(i) }));
}
/** Groups radar items by day of the month for one calendar month (year, 0-based month). */
export function eventsByDay(items: RadarItem[], year: number, month: number): Record<number, RadarItem[]> {
  const out: Record<number, RadarItem[]> = {};
  for (const it of items) {
    const [y, m, d] = it.expiry_date.split("-").map(Number);
    if (y === year && (m ?? 0) - 1 === month && d) (out[d] = out[d] ?? []).push(it);
  }
  return out;
}
/** Demo tones: <=7 critical, <=30 soon, <=90 watch. */
export const urgencyClass = (d: number): "crit" | "soon" | "watch" | "ok" => (d <= 7 ? "crit" : d <= 30 ? "soon" : d <= 90 ? "watch" : "ok");
