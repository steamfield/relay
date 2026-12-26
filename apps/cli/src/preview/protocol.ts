/**
 * What the preview server and its page say to each other, version 1. The page is plain JavaScript in
 * apps/web/preview/, so these types are its reference too. Every address is under `/api/` and needs
 * `Authorization: Bearer <token>`.
 */

/** Why something failed, in the words the page shows. */
export interface Problem {
  message: string;
  repair: string;
}

/** `GET /api/files`: the files the preview was started with. A name is relative to where it started. */
export interface FileList {
  files: { id: string; name: string }[];
}

/** `GET /api/files/<id>`: one file as it is on disk now. */
export interface OpenFile {
  id: string;
  name: string;
  markdown: string;
  /** The SHA-256 of the file's bytes, in hex. */
  revision: string;
}

/** `PUT /api/files/<id>`: the text to write, and the revision it was edited from. */
export interface Save {
  markdown: string;
  base: string;
}

/** The answer to a save: 200. */
export interface Saved {
  revision: string;
}

/** The answer to a save onto a file that changed since `base`: 409. Nothing was written. */
export interface Changed {
  markdown: string;
  revision: string;
}

/**
 * One line of `GET /api/changes`, which stays open. `alive` comes every 15 seconds. A save is sent
 * to every page, the one that saved included.
 */
export type Change =
  { id: string; revision: string } | { id: string; unavailable: Problem } | { alive: true };

/** The body of every other failure: 400, 401, 403, 404, 413 or 500. */
export interface Failed {
  error: Problem;
}
