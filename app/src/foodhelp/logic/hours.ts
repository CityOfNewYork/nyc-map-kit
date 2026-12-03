/**
 * hours.ts — when a Food Help program is open, from its weekly hours.
 *
 * The layer gives each service (a food pantry or a soup kitchen) its own week: for each day,
 * "open" or "closed", and up to three windows, "09:00 AM" to "11:00 AM", New York time.
 * Every window opens and closes on its one day. A window that closes before it opens is a
 * slip in the data and is left out, since there is no telling what was meant.
 */
import { formatter, language } from "../../logic/i18n.ts";

/** The layer's days, Monday first, as its field names write them. */
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** One stretch of a day, as minutes past midnight: [opens, closes]. */
export type Window = [number, number];

/** A service's windows on each day, Monday first. */
export type Week = Window[][];

/** Where a program stands at one minute of the week. `inDays` is 0 for later today, 1 for
 *  tomorrow, up to 7 for this day next week. */
export type OpenStatus =
  | { state: "open"; until: number }
  | { state: "closed"; opens: number; inDays: number };

/** "09:00 AM" as 540, "12:00 PM" as 720, "12:00 AM" as 0. Null for anything else. */
export function minutesOf(time: unknown): number | null {
  const match = /^(\d{2}):(\d{2}) ([AP])M$/.exec(String(time ?? "").trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return (hour % 12 + (match[3] === "P" ? 12 : 0)) * 60 + minute;
}

/** One service's week from a layer record, `service` being "fp" or "sk". Null when no
 *  day has a window that can be read. */
export function weekFromRecord(record: Record<string, unknown>, service: string): Week | null {
  const week = DAYS.map((day) => {
    if (record[`${service}_${day}`] !== "open") return [];
    const windows: Window[] = [];
    for (const i of [1, 2, 3]) {
      const from = minutesOf(record[`${service}_${day}_open${i}`]);
      const to = minutesOf(record[`${service}_${day}_close${i}`]);
      if (from !== null && to !== null && to > from) windows.push([from, to]);
    }
    return windows.sort((a, b) => a[0] - b[0]);
  });
  return week.some((windows) => windows.length) ? week : null;
}

/** Where a program with these `weeks` stands at `minute` past midnight on `day` (0 is
 *  Monday). Open while any window is, until the latest of those closes; otherwise closed
 *  until the next window opens. Null when no week has a window. */
export function statusAt(weeks: Week[], day: number, minute: number): OpenStatus | null {
  const now = weeks.flatMap((week) => week[day])
    .filter(([from, to]) => from <= minute && minute < to);
  if (now.length) return { state: "open", until: Math.max(...now.map(([, to]) => to)) };
  for (let inDays = 0; inDays <= 7; inDays++) {
    const opens = weeks.flatMap((week) => week[(day + inDays) % 7])
      .map(([from]) => from)
      .filter((from) => inDays > 0 || from > minute);
    if (opens.length) return { state: "closed", opens: Math.min(...opens), inDays };
  }
  return null;
}

/** The day of the week in New York at `now`, wherever the reader is: 0 is Monday. */
export function nycWeekday(now: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" })
    .format(now);
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name);
}

/** Day `day` (0 is Monday) as "Mon", or with `long` as "Monday", as the language being
 *  shown writes it. */
export function weekdayName(day: number, long = false): string {
  return formatter(`weekday ${language()} ${long ? "long" : "short"}`, () =>
    new Intl.DateTimeFormat(language(), { weekday: long ? "long" : "short", timeZone: "UTC" }))
    // January 1, 2024 was a Monday.
    .format(Date.UTC(2024, 0, 1 + day));
}
