export type TInterceptorConfig = {
  PORT: number;
  identifier: string;
};

export type TFetchLike = typeof fetch;

export type TRequestData = {
  id: string;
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

export type TInspectorOptions = {
  wsPort?: number;
  dashboardPort?: number;
  startServers?: boolean;
};

export type TInspectorEvent = TRequestData;
