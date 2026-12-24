import { expect, it } from "vitest";
import { type AnchoredPage, anchorProblems, listProblems, missingFileProblems } from "./checks";
import type { DocsPage } from "./pages";

const page = (id: string): DocsPage => ({ id, file: `docs/${id}.md`, label: id, group: "Start" });

it("names each listed page without a file and each file that isn't listed", () => {
  const files = ["docs/colors.md", "docs/draft.md"];
  expect(listProblems([page("colors"), page("render")], files)).toEqual([
    "src/docs/pages.ts lists docs/render.md, but there is no such file.",
    "docs/draft.md isn't in src/docs/pages.ts, so nobody could find it.",
  ]);
});

it("finds nothing wrong when the list and the files agree", () => {
  expect(listProblems([page("colors")], ["docs/colors.md"])).toEqual([]);
});

const link = (href: string, address = href) => ({ href, address, start: 0, end: 0 });

it("names each link to a file that the repository doesn't have", () => {
  const links = [
    link("../DESIGN.md"),
    link("../GONE.md#colors"),
    link("https://example.com/GONE.md"),
    link("#gone"),
  ];
  const exists = (path: string) => path === "DESIGN.md";
  expect(missingFileProblems([{ file: "docs/colors.md", links }], exists)).toEqual([
    "docs/colors.md links to ../GONE.md#colors, but there is no such file.",
  ]);
});

it("names each link to a heading that its page doesn't have", () => {
  const pages: AnchoredPage[] = [
    {
      id: "colors",
      file: "docs/colors.md",
      anchors: new Set(["café"]),
      links: [
        link("#caf%C3%A9"),
        link("#gone"),
        link("render.md#sizes", "/docs/render/#sizes"),
        link("render.md#size", "/docs/render/#size"),
        link("render.md", "/docs/render/"),
        link("https://example.com/docs/render/#size"),
      ],
    },
    { id: "render", file: "docs/render.md", anchors: new Set(["sizes"]), links: [] },
  ];
  expect(anchorProblems(pages)).toEqual([
    "docs/colors.md links to #gone, but that page has no heading for #gone.",
    "docs/colors.md links to render.md#size, but that page has no heading for #size.",
  ]);
});
