import { useEffect, useState } from "react";
import { nycMinute } from "../../warming/logic/hours.ts";
import { nycWeekday } from "../logic/hours.ts";

/** The day of the week (0 is Monday) and the minute of the day in New York. */
export interface NycNow {
  day: number;
  minute: number;
}

/** How often the time is read again: on the clock's quarter hours, when most programs
 *  open and close. New York is a whole number of hours from UTC, so these are its quarter
 *  hours too. */
const QUARTER_HOUR = 15 * 60_000;
/** A timer can fire a moment early, which would read the minute before the quarter hour. */
const MARGIN = 1_000;

function read(): NycNow {
  const now = new Date();
  return { day: nycWeekday(now), minute: nycMinute(now) };
}

/**
 * The day and minute in New York, read on load, on every quarter hour, and when the page
 * is shown again (a hidden page's timers can stop), so a status is never more than a few
 * minutes out of date and the list is not redrawn every minute for nothing.
 */
export function useNycNow(): NycNow {
  const [now, setNow] = useState(read);
  useEffect(() => {
    let timer: number;
    const next = () => window.setTimeout(tick, QUARTER_HOUR - (Date.now() % QUARTER_HOUR) + MARGIN);
    const tick = () => {
      clearTimeout(timer);
      setNow(read());
      timer = next();
    };
    const onShow = () => {
      if (document.visibilityState === "visible") tick();
    };
    timer = next();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
  return now;
}
