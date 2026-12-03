import { Pause } from "../../ui/Pause.tsx";
import { clockTime } from "../../warming/logic/hours.ts";
import type { OpenStatus } from "../logic/hours.ts";
import { weekdayName } from "../logic/hours.ts";
import { t } from "../../logic/i18n.ts";

/** "Open until 11 AM", or "Closed · Opens at 1 PM" later today or "Closed · Opens Tue at
 *  9 AM" on a day to come, with a check or a clock beside it so the colour is not the only sign. `day`
 *  is today, 0 being Monday. Each phrase is its own element, the time inside it as its
 *  language writes one (see logic/i18n.ts). */
export function StatusLine({ status, day }: { status: OpenStatus; day: number }) {
  const open = status.state === "open";
  return (
    <span className={open ? "status open" : "status closed"}>
      {open ? (
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
          <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8 4.8V8l2.2 1.6" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span>
        {status.state === "open" ? (
          <span>{t("Open until {time}", { time: clockTime(status.until) })}</span>
        ) : (
          <>
            <span>{t("Closed")}</span><Pause />{" "}<span aria-hidden="true">·</span>{" "}
            <span>{opens(status, day)}</span>
          </>
        )}
      </span>
    </span>
  );
}

function opens(status: Extract<OpenStatus, { state: "closed" }>, day: number): string {
  const time = clockTime(status.opens);
  if (status.inDays === 0) return t("Opens at {time}", { time });
  return t("Opens {day} at {time}", { day: weekdayName((day + status.inDays) % 7), time });
}
