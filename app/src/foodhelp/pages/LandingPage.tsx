import { useLayoutEffect, useRef } from "react";
import type { Found } from "../../logic/places.ts";
import { Search } from "../../ui/Search.tsx";
import { t } from "../../logic/i18n.ts";

interface LandingPageProps {
  /** The hero is folding away on the way to the map view. */
  leaving: boolean;
  onOpenMap: () => void;
  onFound: (place: Found) => void;
}

/** HRA's site, where New Yorkers apply for SNAP and other food benefits. */
const ACCESS_HRA = "https://a069-access.nyc.gov/accesshra/";

/** The landing view's own part: the hero. The map below it is App's, shared with the map
 *  view. */
export function LandingPage({ leaving, onOpenMap, onFound }: LandingPageProps) {
  const heroRef = useRef<HTMLElement>(null);

  // From its measured height to none, so the transition in warming.css has two lengths
  // to run between; reading offsetHeight again makes the browser take the first one.
  useLayoutEffect(() => {
    const hero = heroRef.current;
    if (!leaving || !hero) return;
    hero.style.height = `${hero.offsetHeight}px`;
    void hero.offsetHeight;
    hero.style.height = "0px";
  }, [leaving]);

  return (
    // Not a landmark of its own: its <h1> names it, and it sits in <main>.
    <section className={leaving ? "hero leaving" : "hero"} ref={heroRef}>
      <div className="hero-inner">
        <h1 tabIndex={-1}>{t("Find free food near you")}</h1>
        <p>
          <span>
            {t("Food pantries and soup kitchens across the five boroughs give out free food.")}
          </span>{" "}
          <span>{t("To apply for SNAP and other food benefits, visit")}</span>{" "}
          <a href={ACCESS_HRA} target="_blank" rel="noopener">
            <span>ACCESS HRA</span>
            <span className="visually-hidden">{" "}{t("(opens in a new tab)")}</span>
          </a>.
        </p>
        <div className="hero-actions">
          <Search onFound={onFound} onClear={() => {}} />
          <button type="button" className="hero-map-link" onClick={onOpenMap}>
            <span>{t("See full map")}</span> <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </section>
  );
}
