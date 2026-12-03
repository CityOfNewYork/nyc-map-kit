import { t } from "../../logic/i18n.ts";

/** The notice at the top of the list, in Food Help NYC's own words: hours and places
 *  change, and the map may not show every place giving out food. */
export function FoodNotice() {
  return (
    <div className="notice" role="note">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
        <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
        </g>
        <circle cx="12" cy="7.6" r="1.3" fill="currentColor" />
      </svg>
      <p>
        <span>{t("Hours and locations are subject to change.")}</span>{" "}
        <span>{t("It is possible additional food locations are open but not featured on this map.")}</span>
      </p>
    </div>
  );
}
