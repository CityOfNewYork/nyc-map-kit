import { describe, expect, test } from "vitest";
import { minutesOf, nycWeekday, statusAt, weekFromRecord, weekdayName } from "./hours.ts";
import type { Week } from "./hours.ts";

/** A week open only on `day` (0 is Monday), in these windows. */
const on = (day: number, ...windows: [number, number][]): Week =>
  Array.from({ length: 7 }, (_, d) => (d === day ? windows : []));

describe("minutesOf", () => {
  test("reads the layer's twelve-hour times, noon and midnight included", () => {
    expect(minutesOf("09:00 AM")).toBe(540);
    expect(minutesOf("01:30 PM")).toBe(810);
    expect(minutesOf("12:00 PM")).toBe(720);
    expect(minutesOf("12:00 AM")).toBe(0);
    expect(minutesOf(" 11:45 PM ")).toBe(23 * 60 + 45);
  });
  test("is null for anything else", () => {
    for (const time of [null, undefined, "", "9:00 AM", "13:00 PM", "00:30 AM", "09:60 AM", "09:00"]) {
      expect(minutesOf(time)).toBeNull();
    }
  });
});

describe("weekFromRecord", () => {
  test("reads each open day's windows in order, and only the service asked for", () => {
    const week = weekFromRecord({
      fp_tue: "open",
      fp_tue_open1: "01:00 PM", fp_tue_close1: "03:00 PM",
      fp_tue_open2: "09:00 AM", fp_tue_close2: "11:00 AM",
      sk_wed: "open", sk_wed_open1: "12:00 PM", sk_wed_close1: "02:00 PM",
    }, "fp");
    expect(week).toEqual(on(1, [540, 660], [780, 900]));
  });
  test("leaves out a closed day's times and a window that closes before it opens", () => {
    expect(weekFromRecord({
      fp_mon: "closed", fp_mon_open1: "09:00 AM", fp_mon_close1: "11:00 AM",
      fp_tue: "open", fp_tue_open1: "09:00 AM", fp_tue_close1: "05:00 AM",
      fp_wed: "open", fp_wed_open1: "01:00 PM", fp_wed_close1: "01:00 PM",
    }, "fp")).toBeNull();
  });
});

describe("statusAt", () => {
  const tuesday = on(1, [540, 660], [780, 900]);
  test("is open until the latest of the windows open now", () => {
    expect(statusAt([tuesday], 1, 600)).toEqual({ state: "open", until: 660 });
    expect(statusAt([tuesday, on(1, [600, 720])], 1, 630)).toEqual({ state: "open", until: 720 });
  });
  test("is closed until the next window, later today or on a day to come", () => {
    expect(statusAt([tuesday], 1, 700)).toEqual({ state: "closed", opens: 780, inDays: 0 });
    expect(statusAt([tuesday], 0, 900)).toEqual({ state: "closed", opens: 540, inDays: 1 });
    expect(statusAt([tuesday], 6, 0)).toEqual({ state: "closed", opens: 540, inDays: 2 });
  });
  test("comes round to the same day next week once today's windows are over", () => {
    expect(statusAt([tuesday], 1, 900)).toEqual({ state: "closed", opens: 540, inDays: 7 });
  });
  test("takes the soonest opening across services", () => {
    expect(statusAt([tuesday, on(1, [480, 500])], 1, 0))
      .toEqual({ state: "closed", opens: 480, inDays: 0 });
  });
  test("is null without a window", () => {
    expect(statusAt([], 1, 600)).toBeNull();
  });
});

describe("days", () => {
  test("nycWeekday is New York's day, wherever the reader is", () => {
    // 3 AM Monday in UTC is still Sunday evening in New York.
    expect(nycWeekday(new Date("2026-11-30T03:00:00Z"))).toBe(6);
    expect(nycWeekday(new Date("2026-11-30T17:00:00Z"))).toBe(0);
  });
  test("weekdayName names a day short or long, Monday first", () => {
    expect(weekdayName(0)).toBe("Mon");
    expect(weekdayName(6, true)).toBe("Sunday");
  });
});
