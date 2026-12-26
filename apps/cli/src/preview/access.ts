/** Checks the address and credentials before routing a request. */
import { timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

/** Returns the refusal status, or undefined for an allowed request. */
export function refusal(headers: IncomingHttpHeaders, port: number, token: string, api: boolean) {
  const { host, origin, authorization } = headers;
  const name = host?.endsWith(`:${port}`) ? host.slice(0, -`:${port}`.length) : host;
  // Browsers leave out port 80.
  if (name === host && port !== 80) return 403;
  if (name !== "127.0.0.1" && name !== "localhost") return 403;
  if (origin !== undefined && origin !== `http://${host}`) return 403;
  if (!api) return undefined;
  const expected = Buffer.from(`Bearer ${token}`);
  const supplied = Buffer.from(authorization ?? "");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return 401;
  return undefined;
}
