import http from "http";

const dashboardHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Server Dashboard</title>
    <script>
      try {
        const ws = new WebSocket("ws://localhost:8080/");
        ws.addEventListener("open", () => {
          ws.send(JSON.stringify({ identifier: "consumer-25012001" }));
        });
        ws.addEventListener("message", (event) => {
          console.log(event.data);
        });
      } catch (e) {
        console.error("next-inspect: Error: ", e);
      }
    </script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap"
    />
    <style>
      :root {
        --bg: #000000;
        --surface: #0a0a0a;
        --surface-hover: #111111;
        --surface-active: #1a1a1a;
        --line: #242424;
        --line-strong: #333333;
        --ink: #ededed;
        --muted: #a1a1a1;
        --subtle: #8f8f8f;
        --accent: #ededed;
        --accent-ink: #0a0a0a;
        --blue: #0070f3;
        --blue-soft: rgba(0, 112, 243, 0.12);
        --ok: #4ade80;
        --ok-soft: rgba(74, 222, 128, 0.1);
        --bad: #ff6166;
        --bad-soft: rgba(255, 97, 102, 0.1);
        --radius: 6px;
        --radius-lg: 12px;
        --font-sans: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI",
          Roboto, "Helvetica Neue", Arial, sans-serif;
        --font-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Monaco,
          Consolas, monospace;
      }

      * {
        box-sizing: border-box;
      }

      html {
        color-scheme: dark;
      }

      body {
        margin: 0;
        min-height: 100vh;
        font-family: var(--font-sans);
        font-size: 14px;
        line-height: 1.5;
        color: var(--ink);
        background: var(--bg);
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
      }

      ::selection {
        background: var(--blue);
        color: #fff;
      }

      .app-shell {
        max-width: 1200px;
        margin: 0 auto;
        padding: 32px 24px;
      }

      .topbar {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        align-items: center;
        padding: 0 0 24px;
        border-bottom: 1px solid var(--line);
      }

      .topbar h1 {
        margin: 0;
        font-size: 32px;
        font-weight: 600;
        letter-spacing: -0.04em;
        line-height: 1.2;
      }

      .topbar p {
        margin: 4px 0 0;
        color: var(--muted);
        font-size: 15px;
      }

      .connection {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-wrap: wrap;
      }

      .connection label {
        color: var(--muted);
        font-size: 13px;
        font-weight: 500;
      }

      input[type="text"] {
        height: 36px;
        padding: 0 12px;
        border-radius: var(--radius);
        border: 1px solid var(--line-strong);
        background: var(--surface);
        color: var(--ink);
        font-family: var(--font-sans);
        font-size: 14px;
        transition:
          border-color 0.15s ease,
          box-shadow 0.15s ease;
      }

      input[type="text"]::placeholder {
        color: var(--subtle);
      }

      input[type="text"]:hover {
        border-color: #454545;
      }

      input[type="text"]:focus {
        outline: none;
        border-color: #8f8f8f;
        box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.08);
      }

      .connection input {
        min-width: 300px;
        font-family: var(--font-mono);
        font-size: 13px;
      }

      button {
        height: 36px;
        border: 1px solid transparent;
        border-radius: var(--radius);
        padding: 0 14px;
        background: var(--accent);
        color: var(--accent-ink);
        font-family: var(--font-sans);
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition:
          background 0.15s ease,
          border-color 0.15s ease,
          color 0.15s ease;
      }

      button:hover {
        background: #cccccc;
      }

      button:focus-visible {
        outline: 2px solid var(--blue);
        outline-offset: 2px;
      }

      #clear-btn {
        background: transparent;
        color: var(--ink);
        border-color: var(--line-strong);
      }

      #clear-btn:hover {
        background: var(--surface-hover);
        border-color: #454545;
      }

      .replay-btn {
        height: 28px;
        padding: 0 10px;
        font-size: 12px;
        background: transparent;
        color: var(--ink);
        border-color: var(--line-strong);
      }

      .replay-btn:hover {
        background: var(--surface-active);
        border-color: #454545;
      }

      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border-radius: 999px;
        padding: 2px 10px;
        font-size: 12px;
        font-weight: 500;
        border: 1px solid transparent;
      }

      .pill::before {
        content: "";
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }

      .pill.connected {
        background: var(--ok-soft);
        border-color: rgba(74, 222, 128, 0.25);
        color: var(--ok);
      }

      .pill.disconnected {
        background: var(--bad-soft);
        border-color: rgba(255, 97, 102, 0.25);
        color: var(--bad);
      }

      .controls {
        margin-top: 24px;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .controls input {
        flex: 1;
      }

      #counter {
        margin-left: auto;
        padding-left: 8px;
        color: var(--muted);
        font-family: var(--font-mono);
        font-size: 13px;
        white-space: nowrap;
      }

      .replay-strip {
        margin-top: 12px;
        padding: 10px 14px;
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: var(--surface);
      }

      #replay-status {
        font-family: var(--font-mono);
        font-size: 12px;
        color: var(--muted);
      }

      #replay-status.ok {
        color: var(--ok);
      }

      #replay-status.error {
        color: var(--bad);
      }

      .content-grid {
        margin-top: 12px;
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: 12px;
      }

      .panel {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: var(--radius-lg);
        overflow: hidden;
      }

      .list-panel {
        max-height: 70vh;
        overflow: auto;
      }

      table {
        border-collapse: collapse;
        width: 100%;
      }

      thead th {
        position: sticky;
        top: 0;
        z-index: 1;
        background: var(--surface);
        color: var(--muted);
        font-size: 12px;
        font-weight: 500;
        border-bottom: 1px solid var(--line);
      }

      th,
      td {
        text-align: left;
        border-bottom: 1px solid var(--line);
        padding: 10px 14px;
        font-size: 13px;
      }

      td {
        font-family: var(--font-mono);
        font-size: 12.5px;
        color: var(--ink);
        word-break: break-all;
      }

      td:first-child {
        color: var(--muted);
        white-space: nowrap;
      }

      tbody tr {
        cursor: pointer;
        transition: background 0.1s ease;
      }

      tbody tr:last-child td {
        border-bottom: none;
      }

      tbody tr:hover {
        background: var(--surface-hover);
      }

      tbody tr.active {
        background: var(--blue-soft);
        box-shadow: inset 2px 0 0 var(--blue);
      }

      .detail-panel {
        padding: 16px;
      }

      .detail-panel h2 {
        margin: 0 0 12px;
        font-size: 16px;
        font-weight: 600;
        letter-spacing: -0.02em;
      }

      pre {
        margin: 0;
        background: #000;
        color: var(--ink);
        border: 1px solid var(--line);
        border-radius: var(--radius);
        padding: 14px;
        min-height: 260px;
        overflow: auto;
        font-family: var(--font-mono);
        font-size: 12.5px;
        line-height: 1.6;
      }

      ::-webkit-scrollbar {
        width: 10px;
        height: 10px;
      }

      ::-webkit-scrollbar-track {
        background: transparent;
      }

      ::-webkit-scrollbar-thumb {
        background: var(--line-strong);
        border-radius: 999px;
        border: 2px solid var(--surface);
      }

      @media (max-width: 900px) {
        .topbar {
          flex-direction: column;
          align-items: flex-start;
        }

        .content-grid {
          grid-template-columns: 1fr;
        }

        .connection input {
          min-width: 220px;
        }
      }
    </style>
  </head>
  <body>
    <main class="app-shell">
      <header class="topbar">
        <div>
          <h1>next-inspect</h1>
          <p>Live server-side network logs</p>
        </div>
        <div class="connection">
          <label for="ws-url">WS URL</label>
          <input id="ws-url" type="text" value="ws://127.0.0.1:8757/ws" />
          <button id="connect-btn" type="button">Connect</button>
          <span id="status-pill" class="pill disconnected">disconnected</span>
        </div>
      </header>

      <section class="controls">
        <input
          id="filter-input"
          type="text"
          placeholder="Filter by method or url"
        />
        <button id="clear-btn" type="button">Clear logs</button>
        <span id="counter">0 logs</span>
      </section>

      <section class="replay-strip">
        <span id="replay-status">Replay status: idle</span>
      </section>

      <section class="content-grid">
        <div class="panel list-panel">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Method</th>
                <th>URL</th>
                <th>Replay</th>
              </tr>
            </thead>
            <tbody id="log-rows"></tbody>
          </table>
        </div>

        <div class="panel detail-panel">
          <h2>Log Details</h2>
          <pre id="details-view">Select a log row to inspect payload.</pre>
        </div>
      </section>
    </main>
  </body>
</html>
`;

// add PORT
export function startConsumerServer() {
  const server = http.createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(dashboardHtml);
    } else {
      res.writeHead(404);
      res.end("Not Found");
    }
  });

  server.listen(3002, () => console.log("API Events are being sent to PORT: ", 3002));
}
