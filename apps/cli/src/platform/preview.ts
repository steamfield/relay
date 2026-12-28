/** Disk operations for the local preview. */
import { constants, watch } from "node:fs";
import { open, readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { ThemeName } from "@steamfield/relay/author";
import { sizeLimit } from "../services/source";

/** Pins the name to its initial destination. */
export const destination = realpath;

/**
 * Reads only regular files, even if a pipe or link replaces the file between checks.
 * @throws {Error} When the name changed destination or the file is unreadable.
 */
export async function readPinned(path: string, target: string) {
  if ((await realpath(path)) !== target) throw new Error("The link changed.");
  const file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile()) throw new Error("Expected a regular file.");
    if (info.size > sizeLimit) throw new Error("Document exceeds 2 MiB.");
    const bytes = await file.readFile();
    if (bytes.length > sizeLimit) throw new Error("Document exceeds 2 MiB.");
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } finally {
    await file.close();
  }
}

/**
 * Takes a snapshot of the bundled assets without following links.
 *
 * @param theme - Written on the page, where it goes before the one that was picked there last.
 * @throws {Error} When the page is missing or unreadable.
 */
export async function pageFiles(root: string, theme?: ThemeName) {
  const assets = new Map<string, Buffer>();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    assets.set(`/${relative(root, path).split(sep).join("/")}`, await readFile(path));
  }
  let index = assets.get("/index.html");
  if (!index) throw new Error("Missing index.html.");
  if (theme) {
    const html = index.toString().replace("<html", `<html data-theme="${theme}"`);
    index = Buffer.from(html);
    assets.set("/index.html", index);
  }
  assets.set("/", index);
  return assets;
}

/** Watches a directory until the preview stops. */
export const watchFolder = watch;
