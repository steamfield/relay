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
      "The steps play, Payments opens to show what is inside it, and the diagram can use your site’s colors.",
  },
  {
    id: "editor",
    name: "VS Code",
    keeps:
      "Relay’s extension shows the diagram beside the file and redraws it as you type. The steps play there too.",
    setup: {
      text: "For now you build the extension from source.",
      href: `${site.docs}vscode/`,
    },
  },
  {
    id: "github",
    name: "GitHub",
    keeps:
      "GitHub draws the file with Mermaid. It shows the parts, the links and the colors you set, but not Relay’s steps, states or color key.",
  },
  {
    id: "svg",
    name: "SVG file",
    keeps: "A picture of one diagram at one step.",
  },
];
