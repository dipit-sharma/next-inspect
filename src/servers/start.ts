import { DEFAULT_DASHBOARD_PORT, DEFAULT_WS_PORT } from "../constants";
import { startConsumerServer } from "./consumer-server";
import { startWebSocketServer } from "./ws-server";

export function startInspectorServers(
  wsPort = DEFAULT_WS_PORT,
  dashboardPort = DEFAULT_DASHBOARD_PORT,
) {
  startWebSocketServer(wsPort);
  startConsumerServer(dashboardPort, wsPort);
}
