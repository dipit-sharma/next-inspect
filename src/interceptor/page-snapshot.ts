import { AsyncLocalStorage } from "node:async_hooks";
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { TInspectorEvent, TPageSnapshot } from "../interfaces/types";

// Context of the incoming page request currently being handled. Outgoing
// fetch/http calls read it to know which page render triggered them.
type TPageContext = { pageRequestId: string };

export const pageContext = new AsyncLocalStorage<TPageContext>();

const KEY = Symbol.for("next-inspect.page-snapshot");

// cap on raw bytes collected per response, and on the decoded body forwarded
const MAX_RAW_BYTES = 4 * 1024 * 1024;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

// Next.js internals and static assets: never page renders
const IGNORED_PATH_PREFIXES = [
  "/_next/static",
  "/_next/image",
  "/_next/webpack-hmr",
  "/__nextjs",
  "/favicon.ico",
];

function isIgnoredPath(url: string | undefined) {
  if (!url) return true;
  return IGNORED_PATH_PREFIXES.some((prefix) => url.startsWith(prefix));
}

function toBuffer(chunk: unknown, encoding?: unknown): Buffer | null {
  if (chunk === undefined || chunk === null) return null;
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) {
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }
  if (typeof chunk === "string") {
    return Buffer.from(
      chunk,
      typeof encoding === "string" ? (encoding as BufferEncoding) : "utf8",
    );
  }
  return null;
}

// Header lookup that also works when headers were passed straight to
// writeHead() (those don't show up in getHeader()).
function getResponseHeader(res: http.ServerResponse, name: string) {
  const value = res.getHeader(name);
  if (value !== undefined) return String(value);
  const raw = (res as any)._header;
  if (typeof raw !== "string") return "";
  const match = raw.match(new RegExp(`^${name}:\\s*(.*)$`, "im"));
  return match ? match[1].trim() : "";
}

function classify(contentType: string): TPageSnapshot["snapshotType"] | null {
  const type = contentType.toLowerCase();
  if (type.includes("text/html")) return "html";
  if (type.includes("text/x-component")) return "rsc";
  return null;
}

// Next.js may compress responses; undo it so the dashboard gets readable text.
// SYNC_FLUSH lets a truncated stream still decode as far as it goes.
function decode(raw: Buffer, encoding: string): Buffer {
  try {
    switch (encoding.toLowerCase()) {
      case "gzip":
      case "x-gzip":
        return zlib.gunzipSync(raw, {
          finishFlush: zlib.constants.Z_SYNC_FLUSH,
        });
      case "deflate":
        return zlib.inflateSync(raw, {
          finishFlush: zlib.constants.Z_SYNC_FLUSH,
        });
      case "br":
        return zlib.brotliDecompressSync(raw, {
          finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH,
        });
      default:
        return raw;
    }
  } catch {
    return raw;
  }
}

function requestUrl(req: http.IncomingMessage) {
  const forwarded = req.headers["x-forwarded-proto"];
  const proto =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded) ||
    ((req.socket as any)?.encrypted ? "https" : "http");
  const host = req.headers.host || "localhost";
  return `${proto}://${host}${req.url || "/"}`;
}

// Wrap res.write/res.end to copy the bytes that go out, then emit a snapshot
// once the response finishes (or the client goes away).
function captureResponse(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  id: string,
  emit: (data: TInspectorEvent) => void,
) {
  const start = performance.now();
  const chunks: Buffer[] = [];
  let rawBytes = 0;
  let rawTruncated = false;

  const collect = (chunk: unknown, encoding: unknown) => {
    const buf = toBuffer(chunk, encoding);
    if (!buf || buf.length === 0) return;
    if (rawBytes >= MAX_RAW_BYTES) {
      rawTruncated = true;
      return;
    }
    const room = MAX_RAW_BYTES - rawBytes;
    const piece = buf.length > room ? buf.subarray(0, room) : buf;
    if (piece.length < buf.length) rawTruncated = true;
    // copy: callers may reuse their buffers after write() returns
    chunks.push(Buffer.from(piece));
    rawBytes += piece.length;
  };

  const originalWrite = res.write;
  const originalEnd = res.end;

  res.write = function (this: http.ServerResponse, chunk: any, ...rest: any[]) {
    collect(chunk, typeof rest[0] === "string" ? rest[0] : undefined);
    return (originalWrite as any).call(this, chunk, ...rest);
  } as typeof res.write;

  res.end = function (this: http.ServerResponse, chunk?: any, ...rest: any[]) {
    if (typeof chunk !== "function") {
      collect(chunk, typeof rest[0] === "string" ? rest[0] : undefined);
    }
    return (originalEnd as any).call(this, chunk, ...rest);
  } as typeof res.end;

  let reported = false;
  const report = (aborted: boolean) => {
    if (reported) return;
    reported = true;

    const contentType = getResponseHeader(res, "content-type");
    const snapshotType = classify(contentType);
    if (!snapshotType) return;

    const decoded = decode(
      Buffer.concat(chunks),
      getResponseHeader(res, "content-encoding"),
    );
    const truncated = rawTruncated || decoded.length > MAX_BODY_BYTES;
    const body = decoded
      .subarray(0, Math.min(decoded.length, MAX_BODY_BYTES))
      .toString("utf8");

    emit({
      kind: "page",
      id,
      method: req.method || "GET",
      url: requestUrl(req),
      status: res.statusCode,
      start,
      end: performance.now(),
      contentType,
      snapshotType,
      size: decoded.length,
      truncated,
      aborted,
      body,
    });
  };

  res.once("finish", () => report(false));
  res.once("close", () => report(!res.writableFinished));
}

// Hook every http(s) server in this process: run each incoming request inside
// a page context and capture HTML / RSC responses. Development only.
export function registerPageSnapshots(emit: (data: TInspectorEvent) => void) {
  if (process.env.NODE_ENV !== "development") return;
  const g = globalThis as any;
  if (g[KEY]) return; // guard against HMR re-runs
  g[KEY] = true;

  for (const ServerClass of [http.Server, https.Server]) {
    const proto = ServerClass.prototype as any;
    const originalEmit = proto.emit;

    proto.emit = function (this: unknown, event: string | symbol, ...args: any[]) {
      if (event !== "request") return originalEmit.call(this, event, ...args);

      const [req, res] = args as [http.IncomingMessage, http.ServerResponse];
      if (req.method === "HEAD" || isIgnoredPath(req.url)) {
        return originalEmit.call(this, event, ...args);
      }

      const id = crypto.randomUUID();
      try {
        captureResponse(req, res, id, emit);
      } catch {
        // never break the app because of the inspector
      }
      return pageContext.run({ pageRequestId: id }, () =>
        originalEmit.call(this, event, ...args),
      );
    };
  }
}
