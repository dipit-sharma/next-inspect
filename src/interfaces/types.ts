export type TInterceptorConfig = {
  PORT: number;
  identifier: string;
};

export type TFetchLike = typeof fetch;

export type TRequestData = {
  kind?: "request";
  id: string;
  // id of the incoming page request (TPageSnapshot.id) this call was made while rendering
  pageRequestId?: string;
  start: number;
  end: number;
  curl?: string;
  status?: number;
  cached?: boolean; // from response headers
  method: string;
  url: string;
  ttfb?: number;
  phase: "start" | "headers" | "done" | "error";
  error?: string;
  requetHeaders?: Record<string, string | number | boolean>;
  responseHeaders?: Record<string, string | number | boolean>;
};

// The real response the Next.js server sent for one incoming request (dev only).
export type TPageSnapshot = {
  kind: "page";
  id: string;
  method: string;
  url: string;
  status: number;
  start: number;
  end: number;
  contentType: string;
  // "html" for document requests, "rsc" for RSC payloads (client navigations, server actions)
  snapshotType: "html" | "rsc";
  // decoded body size in bytes (before truncation)
  size: number;
  truncated: boolean;
  aborted: boolean;
  // stripped by the ws server before forwarding; fetched on demand by the dashboard
  body?: string;
};

export type TInspectorEvent = TRequestData | TPageSnapshot;
