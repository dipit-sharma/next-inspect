import dc from "node:diagnostics_channel";
import { connectServer } from ".";
import { DEFAULT_DASHBOARD_PORT, DEFAULT_WS_PORT } from "../constants";
import { TInspectorOptions, TRequestData } from "../interfaces/types";
import { normalizeHeaders } from "./normalize";

const KEY = Symbol.for("my-inspector.registered");

function resolveOptions(options?: number | TInspectorOptions) {
  const opts = typeof options === "number" ? { wsPort: options } : options || {};
  return {
    wsPort: opts.wsPort ?? DEFAULT_WS_PORT,
    dashboardPort: opts.dashboardPort ?? DEFAULT_DASHBOARD_PORT,
    startServers: opts.startServers ?? true,
  };
}

export function registerNodeInterceptor(options?: number | TInspectorOptions) {
  if ((globalThis as any)[KEY]) return; // guard against dev re-runs / HMR
  (globalThis as any)[KEY] = true;

  const { wsPort: PORT, dashboardPort, startServers } = resolveOptions(options);

  // run the WebSocket relay + dashboard inside this process (never in production);
  // loaded lazily so the `ws` dependency is only pulled in when needed
  if (startServers && process.env.NODE_ENV !== "production") {
    import("../servers/start")
      .then(({ startInspectorServers }) =>
        startInspectorServers(PORT, dashboardPort),
      )
      .catch((err) =>
        console.error("next-inspect: failed to start inspector servers", err),
      );
  }

  const emit = connectServer(PORT);

  // The WebSocket handshake to the inspector goes through undici too; skip it
  const selfHosts = new Set([
    `localhost:${PORT}`,
    `127.0.0.1:${PORT}`,
    `[::1]:${PORT}`,
  ]);
  const isSelf = (url: string) => {
    try {
      return selfHosts.has(new URL(url).host);
    } catch {
      return false;
    }
  };

  const inflight = new WeakMap<object, TRequestData>();

  // ---- fetch (undici) ----
  dc.subscribe("undici:request:create", (msg: any) => {
    const { request } = msg;
    if (isSelf(request.origin)) return;
    inflight.set(request, {
      id: crypto.randomUUID(),
      start: performance.now(),
      method: request.method,
      url: request.origin + request.path,
      phase: "start",
      requetHeaders: normalizeHeaders(request?.headers),
      end: performance.now()
    });
  });

  dc.subscribe("undici:request:headers", (msg: any) => {
    const { request, response } = msg; // response.statusCode, response.headers (Buffer[] pairs)
    const e = inflight.get(request);
    if (e)
      emit({
        ...e,
        status: response.statusCode,
        ttfb: performance.now() - e.start,
        phase: "headers",
        responseHeaders: normalizeHeaders(response?.headers),
      });
  });

  dc.subscribe("undici:request:trailers", (msg: any) => {
    // body fully received
    const e = inflight.get(msg.request);
    if (e)
      emit({
        ...e,
        phase: "done",
        end: performance.now(),
        ttfb: performance.now() - e.start,
      });
  });

  dc.subscribe("undici:request:error", (msg: any) => {
    const e = inflight.get(msg.request);
    if (e) emit({ ...e, phase: "error", error: String(msg.error) });
  });

  // ---- http/https (axios etc.) ----
  dc.subscribe("http.client.request.start", (msg: any) => {
    const req = msg.request; // ClientRequest
    inflight.set(req, {
      id: crypto.randomUUID(),
      start: performance.now(),
      method: req.method,
      url: `${req.protocol}//${req.host}${req.path}`,
      phase: "start",
      end: performance.now()
    });
  });

  dc.subscribe("http.client.response.finish", (msg: any) => {
    const e = inflight.get(msg.request);
    if (e)
      emit({
        ...e,
        status: msg.response.statusCode,
        end: performance.now(),
        ttfb: performance.now() - e.start,
        phase: "done",
      });
  });

  dc.subscribe("http.client.request.error", (msg: any) => {
    const e = inflight.get(msg.request);
    if (e) emit({ ...e, phase: "error", error: String(msg.error) });
  });
}
