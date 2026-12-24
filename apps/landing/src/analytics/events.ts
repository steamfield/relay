/** The events the site sends, besides page views. Values are short fixed words, never what a visitor typed. */
export const events = {
  /** The copy button beside an install command was pressed. A browser can still refuse the clipboard. */
  installCopied: "install_copied",
  /** A link to Playground was followed. */
  playgroundOpened: "playground_opened",
  /** A link to the repository was followed. */
  repositoryOpened: "repository_opened",
  /** A link to the package on npm was followed. */
  packageOpened: "package_opened",
} as const;

export type EventName = (typeof events)[keyof typeof events];
/** Where on the site it happened. */
export type Surface = "header" | "footer" | "docs" | "landing";
export type SiteEvent = { name: EventName; surface: Surface };
