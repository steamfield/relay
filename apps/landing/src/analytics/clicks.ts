/** Says which click is which event. Reads only the element and the page's path. */
import { site } from "../site";
import { type EventName, events, type SiteEvent, type Surface } from "./events";

const REPOSITORY = new URL(site.repo);
const NPM_HOSTS = ["www.npmjs.com", "npmjs.com"];

/** The event a click on `target` stands for, or `null` when it isn't one the site counts. */
export function eventOf(target: Element, path: string): SiteEvent | null {
  const name = nameOf(target, path);
  return name && { name, surface: surfaceOf(target, path) };
}

function nameOf(target: Element, path: string): EventName | null {
  if (target.closest("[data-copy-install]")) return events.installCopied;
  const href = target.closest("a[href]")?.getAttribute("href");
  const destination = href ? addressOf(href, path) : null;
  return destination && destinationEvent(destination);
}

/** Where a link on the page at `path` leads, or `null` when its `href` isn't an address. */
function addressOf(href: string, path: string): URL | null {
  try {
    return new URL(href, new URL(path, site.url));
  } catch {
    // A malformed link leads nowhere the site counts.
    return null;
  }
}

function destinationEvent({ origin, hostname, pathname }: URL): EventName | null {
  if (origin === new URL(site.url).origin)
    return pathname.startsWith("/playground/") ? events.playgroundOpened : null;
  if (origin === REPOSITORY.origin)
    return isAtOrBelow(pathname, REPOSITORY.pathname) ? events.repositoryOpened : null;
  if (NPM_HOSTS.includes(hostname))
    return isAtOrBelow(pathname, `/package/${site.package}`) ? events.packageOpened : null;
  return null;
}

/** Whole path segments, so `/steamfield/relay-other` isn't below `/steamfield/relay`. */
function isAtOrBelow(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function surfaceOf(target: Element, path: string): Surface {
  if (target.closest("header")) return "header";
  if (target.closest("footer")) return "footer";
  return path.startsWith("/docs/") ? "docs" : "landing";
}
