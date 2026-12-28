/** Puts the font of a theme in a page of drawings, so a picture of it needs nothing installed. */
import { readFile } from "node:fs/promises";

const fonts = { "Relay Bitter": "bitter.woff2", "Relay Rubik": "rubik.woff2" };

async function face(family: string, file: string) {
  const beside = import.meta.resolve("@steamfield/relay/fonts/bitter.css");
  const data = await readFile(new URL(file, beside), "base64");
  return `<style>@font-face{font-family:"${family}";font-weight:400 700;src:url(data:font/woff2;base64,${data})}</style>`;
}

/**
 * Writes the font into the page, and into each drawing that is an image, which can't use the page's.
 * A page whose drawings use the system's font stays as it is.
 *
 * @throws {Error} When the package's own font can't be read.
 */
export async function withThemeFont(html: string): Promise<string> {
  for (const [family, file] of Object.entries(fonts)) {
    // Only a drawing's own attribute counts, because a part can be named after a font.
    const used = `font-family="'${family}'`;
    const inImages = html.includes(encodeURIComponent(used));
    if (!inImages && !html.includes(used)) continue;
    const style = await face(family, file);
    if (!inImages) return html.replace("</head>", () => `${style}</head>`);
    const encoded = encodeURIComponent(style);
    return html.replace(/ src="data:image\/svg\+xml,%3Csvg.*?%3E/g, (opening) => opening + encoded);
  }
  return html;
}
