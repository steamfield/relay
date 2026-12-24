/** The places one Relay file can be shown, in tab order, and what each of them keeps of it. */
import { site } from "../../site";

export type HostId = "docs" | "editor" | "github" | "svg";
export type Host = {
  id: HostId;
  name: string;
  keeps: string;
  /** What it takes to get there, when that isn't obvious, and the page that explains it. */
  setup?: { text: string; href: string };
};

export const hosts: readonly Host[] = [
  {
    id: "docs",
    name: "Docs site",
    keeps:
      "Keeps everything. The steps play, Payments opens to show what is inside it, and the diagram can use your site’s colors.",
  },
  {
    id: "editor",
    name: "VS Code",
    keeps:
      "Keeps everything, beside the file. With Relay’s extension the drawing follows your edits.",
    setup: {
      text: "For now you build the extension from source.",
      href: `${site.docs}vscode/`,
    },
  },
  {
    id: "github",
    name: "GitHub",
    keeps:
      "Keeps the parts, the links and your own colors, drawn by Mermaid. The steps, states and color key don’t show.",
  },
  {
    id: "svg",
    name: "SVG file",
    keeps: "Keeps one diagram at one step, as a picture. It needs no scripts.",
  },
];
