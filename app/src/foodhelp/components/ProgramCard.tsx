import type { LngLat } from "../../logic/places.ts";
import type { Model, Site } from "../../logic/types.ts";
import { Card } from "../../ui/Card.tsx";
import { CategoryIcon } from "../../ui/CategoryIcon.tsx";
import { clockTime } from "../../warming/logic/hours.ts";
import { weekdayName } from "../logic/hours.ts";
import {
  PINS, SERVICE_LABELS, programDetails, programKinds, programStatus,
} from "../logic/programs.ts";
import { StatusLine } from "./StatusLine.tsx";
import { useNycNow } from "./useNycNow.ts";
import { t } from "../../logic/i18n.ts";

interface ProgramCardProps {
  feature: Site;
  model: Model;
  /** Where the reader searched for, or null. */
  origin: LngLat | null;
}

/**
 * One program's card: the block's Card (ui/Card.tsx), configured by PROGRAM_CONFIG, with
 * what only a program has — its kinds under the name, whether it is open now, and each
 * service's week of hours.
 */
export function ProgramCard({ feature, model, origin }: ProgramCardProps) {
  const now = useNycNow();
  const kinds = programKinds(feature);
  const status = programStatus(feature, now.day, now.minute);
  return (
    <Card feature={feature} model={model} origin={origin}
          meta={kinds.length > 0 && kinds.map((kind) => (
            <span key={kind.code} className="card-meta-item">
              <CategoryIcon {...PINS[kind.service === "fp" ? "pantry" : "kitchen"]} />
              <span>{t(kind.label)}</span>
            </span>
          ))}
          status={status && <StatusLine status={status} day={now.day} />}
          hours={<Hours feature={feature} />} />
  );
}

/** Each service's open days, a line each: "Tue 9 AM – 11 AM, 1 PM – 3 PM", under the
 *  service's name when the program runs both. Nothing when no service has hours. */
function Hours({ feature }: { feature: Site }) {
  const { weeks } = programDetails(feature);
  const services = programKinds(feature)
    .map((kind) => kind.service)
    .filter((service) => weeks[service]);
  if (!services.length) return null;
  return (
    <span className="program-hours">
      {services.map((service) => (
        <span key={service} className="program-hours-service">
          {services.length > 1 && <strong>{t(SERVICE_LABELS[service])}</strong>}
          {weeks[service]!.map((windows, day) => windows.length > 0 && (
            <span key={day} className="program-hours-day">
              <span>{weekdayName(day)}</span>{" "}
              <span>{windows.map(([from, to]) =>
                t("{from} – {to}", { from: clockTime(from), to: clockTime(to) })).join(", ")}</span>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}
