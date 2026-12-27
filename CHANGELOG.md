# Changelog

## 0.2.8 — First release

### Features

- **Server-side request capture**: intercepts outgoing `fetch` (undici) and `http`/`https` requests (e.g. axios) made by the Next.js Node.js runtime, using `node:diagnostics_channel`.
- **Live dashboard**: captured requests stream to a browser dashboard over WebSocket as they happen.
- **Waterfall view**: a timeline of requests, similar to the browser's network waterfall, with a tooltip for each request.
- **Request details**: method, URL, status, TTFB, duration, and request and response headers for each request.
- **Cache detection**: flags responses served from a cache, based on known cache headers.
- **Request filtering**: filter the request list by method or URL.
- **Copy as cURL**: copy any captured request as a cURL command.
- **Replay**: re-send a captured request from the browser.
- **Built-in servers**: the WebSocket relay and dashboard start inside the Next.js process during development and never in production (`startServers` option).
- **Configurable ports**: set the WebSocket port (default `8080`) and dashboard port (default `3002`) with `registerNodeInterceptor({ wsPort, dashboardPort })`.
- **Standalone CLI**: `npx next-inspect --ws-port <port> --dashboard-port <port>` runs the inspector on its own.
- **Resilient connection**: the interceptor queues up to 1000 events while the inspector is unreachable and reconnects with backoff; the relay buffers events until a dashboard connects.
- **HMR-safe**: registering more than once (dev re-runs, hot reload) is ignored.

### Requirements

- Node.js ≥ 18
- Next.js Node.js runtime only (Edge runtime not supported yet)

---


// 3. fix curl copy bug
// 4. integrate final html UI to dashboard
// 5. create images for read me