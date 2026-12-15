import type { Site } from "../../logic/types.ts";
import { CategoryIcon } from "../../ui/CategoryIcon.tsx";
import { Pause } from "../../ui/Pause.tsx";
import { PINS, SITE_MARK, programDetails, programKinds, programStatus } from "../logic/programs.ts";
import { StatusLine } from "./StatusLine.tsx";
import type { NycNow } from "./useNycNow.ts";
import { AS_GIVEN, t } from "../../logic/i18n.ts";

/** A program's lines in a list: its name, its kinds, whether it is open as of `now`, and
 *  its address. */
export function programRow(feature: Site, now: NycNow) {
  const p = feature.properties;
  const kinds = programKinds(feature);
  const status = programStatus(feature, now.day, now.minute);
  return (
    <>
      <span className="name" {...AS_GIVEN}>{p.org}</span>
      {kinds.length > 0 && (
        <><Pause /><span className="type">{kinds.map((kind) => t(kind.label)).join(" · ")}</span></>
      )}
      {status && (
        <><Pause /><span className="row-status"><StatusLine status={status} day={now.day} /></span></>
      )}
      <Pause />
      <span className="addr" {...AS_GIVEN}>{p.address}</span>
    </>
  );
}

/** A program's mark, as its pin carries it. */
export function programMarker(feature: Site) {
  const { pin } = programDetails(feature);
  return <CategoryIcon {...(pin ? PINS[pin] : SITE_MARK)} />;
}
