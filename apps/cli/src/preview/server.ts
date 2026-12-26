/** Serves the bundled page and the authenticated preview protocol on loopback. */
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname } from "node:path";
import { sizeLimit } from "../services/source";
import { refusal } from "./access";
import type { PreviewFiles } from "./files";
import type { Change, Save } from "./protocol";

const types = new Map(
  Object.entries({
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".json": "application/json",
    ".wasm": "application/wasm",
  }),
);
const policy =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function json(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}
function fail(
  res: ServerResponse,
  status: number,
  message: string,
  repair = "Reopen the address printed by Relay.",
) {
  json(res, status, { error: { message, repair } });
}

async function decode(req: IncomingMessage): Promise<Save | 400 | 413> {
  if (Number(req.headers["content-length"]) > sizeLimit) return 413;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > sizeLimit) return 413;
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
    if (
      typeof body?.markdown !== "string" ||
      !body.markdown.isWellFormed() ||
      typeof body.base !== "string" ||
      !/^[a-f0-9]{64}$/.test(body.base) ||
      Object.keys(body).length !== 2
    )
      return 400;
    return body;
  } catch {
    return 400;
  }
}

async function document(
  req: IncomingMessage,
  res: ServerResponse,
  files: PreviewFiles,
  id: string,
) {
  const entry = files.find(id);
  if (!entry) return fail(res, 404, "Unknown file.");
  const { name } = entry;
  if (req.method === "GET") return json(res, 200, { id, name, ...(await files.read(entry)) });
  if (req.method !== "PUT") return fail(res, 400, "Use GET or PUT for a file.");
  const body = await decode(req);
  if (body === 400)
    return fail(res, 400, "Invalid save.", "Send UTF-8 JSON with markdown and a base revision.");
  if (body === 413) {
    res.setHeader("Connection", "close");
    return fail(res, 413, "The save exceeds 2 MiB.", "Shorten the document.");
  }
  try {
    const saved = await files.save(entry, body);
    json(res, "markdown" in saved ? 409 : 200, saved);
  } catch (error) {
    if (error instanceof RangeError) return fail(res, 413, error.message, "Shorten the document.");
    await files.read(entry);
    fail(res, 500, `Relay could not save ${name}.`, "Check write permissions and free space.");
  }
}

function stream(res: ServerResponse, clients: Set<ServerResponse>) {
  res.writeHead(200, { "Content-Type": "application/x-ndjson" });
  res.flushHeaders();
  clients.add(res);
  res.once("close", () => clients.delete(res));
}

function routes(
  files: PreviewFiles,
  page: Map<string, Buffer>,
  token: string,
  clients: Set<ServerResponse>,
) {
  return (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", policy);
    const path = req.url ?? "";
    const api = path.startsWith("/api/");
    const denied = refusal(req.headers, req.socket.localPort ?? 0, token, api);
    if (denied) return fail(res, denied, "Access refused.");
    const id = /^\/api\/files\/([^/]+)$/.exec(path)?.[1];
    if (id) {
      void document(req, res, files, id).catch(() =>
        fail(
          res,
          404,
          "The file is unavailable.",
          "Restore it at its original location and check read permissions.",
        ),
      );
      return;
    }
    if (req.method !== "GET") return fail(res, 400, "Use GET for this address.");
    if (path === "/api/files") return json(res, 200, { files: files.list });
    if (path === "/api/changes") return stream(res, clients);
    const asset = api ? undefined : page.get(path);
    if (!asset) return fail(res, 404, "Unknown address.");
    res.writeHead(200, {
      "Content-Type":
        types.get(extname(path === "/" ? "/index.html" : path)) ?? "application/octet-stream",
    });
    res.end(asset);
  };
}

/**
 * Starts a preview with a fresh token and owns all open connections.
 * @throws {Error} When the port or a watched folder is unavailable.
 */
export async function listen(
  files: PreviewFiles,
  page: Map<string, Buffer>,
  port: number,
  heartbeatMs = 15000,
) {
  const token = randomBytes(32).toString("base64url");
  const clients = new Set<ServerResponse>();
  const send = (change: Change) => {
    const line = `${JSON.stringify(change)}\n`;
    for (const client of clients) if (!client.write(line)) client.destroy();
  };
  const server = createServer({ joinDuplicateHeaders: true }, routes(files, page, token, clients));
  const failed = Promise.withResolvers<Error>();
  const stop = files.watch(send, failed.resolve);
  try {
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
  } catch (error) {
    stop();
    throw error;
  }
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing port.");
  const heartbeat = setInterval(() => send({ alive: true }), heartbeatMs);
  return {
    url: `http://127.0.0.1:${address.port}/#preview/${token}`,
    failed: failed.promise,
    async close() {
      clearInterval(heartbeat);
      stop();
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
      await files.idle();
    },
  };
}
