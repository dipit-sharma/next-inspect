import http from "http";
import { DEFAULT_DASHBOARD_PORT, DEFAULT_WS_PORT } from "../constants";
import { dashboardHtml, WS_PORT_PLACEHOLDER } from "./dashboard-html";

export function startConsumerServer(
  port = DEFAULT_DASHBOARD_PORT,
  wsPort = DEFAULT_WS_PORT,
) {
  // point the dashboard at the configured WebSocket port
  const html = dashboardHtml.replace(WS_PORT_PLACEHOLDER, String(wsPort));

  const server = http.createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    } else {
      res.writeHead(404);
      res.end("Not Found");
    }
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.warn(`next-inspect: port ${port} is in use`);
    } else {
      console.error("next-inspect: dashboard server error", err);
    }
  });

  server.listen(port, () =>
    console.log(`next-inspect: dashboard running at http://localhost:${port}`),
  );
  return server;
}
