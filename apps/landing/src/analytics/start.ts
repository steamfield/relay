/** What every page calls. A build without a key sends nothing and loads nothing. */
import { createHumanGate } from "@steamfield/ui/human-gate";
import { eventOf } from "./clicks";

const MIDDLE_BUTTON = 1;

/** Counts this page view and the clicks worth knowing about. Does nothing without a key. */
export function startAnalytics(key: string | undefined): void {
  if (!key) return;
  // The gate listens from here, so an input that comes before the client has loaded still counts.
  const gate = createHumanGate();
  const client = import("./client")
    .then(({ startClient }) => startClient(key, gate))
    // Analytics is optional: when it's blocked or fails to start, the page goes on without it.
    .catch(() => null);

  const countClick = (click: MouseEvent) => {
    const event = click.target instanceof Element && eventOf(click.target, location.pathname);
    if (event) client.then((analytics) => analytics?.track(event));
  };
  document.addEventListener("click", countClick, { capture: true });
  document.addEventListener(
    "auxclick",
    (click) => {
      if (opensLink(click)) countClick(click);
    },
    { capture: true },
  );
}

/** A middle click opens a link in a new tab. It doesn't press a button, and a right click does neither. */
function opensLink({ button, target }: MouseEvent): boolean {
  return button === MIDDLE_BUTTON && target instanceof Element && target.closest("a") !== null;
}
