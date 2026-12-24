/** The docs pages in reading order. A page that isn't here isn't published. */

export type DocsGroup = "Start" | "Use it" | "Reference";

export type DocsPage = {
  /** The page's address, `/docs/<id>/`. */
  id: string;
  /** The Markdown file, from the repository root. */
  file: string;
  /** The page's name in the sidebar, where its title is too long. */
  label: string;
  group: DocsGroup;
};

export const docsPages: readonly DocsPage[] = [
  { id: "getting-started", file: "docs/getting-started.md", label: "Get started", group: "Start" },
  { id: "author-guide", file: "docs/author-guide.md", label: "Write a diagram", group: "Start" },
  { id: "large-systems", file: "docs/large-systems.md", label: "Large systems", group: "Start" },
  { id: "publish", file: "docs/publish.md", label: "Publish on your site", group: "Use it" },
  { id: "render", file: "docs/render.md", label: "Draw an SVG in Node", group: "Use it" },
  { id: "reader", file: "docs/reader.md", label: "Show Markdown in an app", group: "Use it" },
  { id: "colors", file: "docs/colors.md", label: "Use your own colors", group: "Use it" },
  { id: "command", file: "docs/command.md", label: "The relay command", group: "Use it" },
  { id: "agents", file: "docs/agents.md", label: "Coding agents", group: "Use it" },
  { id: "vscode", file: "docs/vscode.md", label: "VS Code", group: "Use it" },
  { id: "language", file: "Language.md", label: "Language reference", group: "Reference" },
  { id: "limits", file: "docs/limits.md", label: "Support and limits", group: "Reference" },
];

/**
 * Files in `docs/` that may stay unpublished without failing the build. `docs/install.md` is being split
 * into the pages above. A link to one leads to GitHub.
 */
export const unpublishedFiles: readonly string[] = ["docs/install.md"];
