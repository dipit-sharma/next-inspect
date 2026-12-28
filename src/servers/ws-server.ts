import { WebSocketServer, type WebSocket } from "ws";
import { DEFAULT_WS_PORT } from "../constants";

// unique identifier
const UID = "consumer-25012001";

// events held while no dashboard is connected
const MAX_BUFFERED_EVENTS = 1000;

// to convert array buffer into readable data
function toText(data: ArrayBuffer) {
  const buffer = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
  return buffer.toString("utf8");
}

// creates a server and simply consumes and sends any message provided by the client
export function startWebSocketServer(port = DEFAULT_WS_PORT) {
  const wss = new WebSocketServer({
    port,
    perMessageDeflate: {
      zlibDeflateOptions: {
        // See zlib defaults.
        chunkSize: 1024,
        memLevel: 7,
        level: 3,
      },
      zlibInflateOptions: {
        chunkSize: 10 * 1024,
      },
      // Other options settable:
      clientNoContextTakeover: true, // Defaults to negotiated value.
      serverNoContextTakeover: true, // Defaults to negotiated value.
      serverMaxWindowBits: 10, // Defaults to negotiated value.
      // Below options specified as default values.
      concurrencyLimit: 10, // Limits zlib concurrency for perf.
      threshold: 1024, // Size (in bytes) below which messages
      // should not be compressed if context takeover is disabled.
    },
  });

  wss.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.warn(
        `next-inspect: port ${port} is in use`,
      );
    } else {
      console.error("next-inspect: WebSocket server error", err);
    }
  });

  let dataBuffer: any[] = [];
  let consumerConnection: WebSocket | null = null;

  function sendEvent() {
    // keep buffering until a dashboard is connected
    if (!consumerConnection) return;
    dataBuffer.forEach((data) => {
      consumerConnection?.send(JSON.stringify(data));
    });
    dataBuffer = [];
  }

  wss.on("connection", function connection(ws) {
    console.log("Websocket server started");
    ws.on("error", console.error);

    ws.on("message", function message(data) {
      // {data: Object, identifier: string}
      const stringData = toText(data as ArrayBuffer);
      let jsonData: any;
      try {
        jsonData = JSON.parse(stringData);
      } catch {
        return;
      }

      if (jsonData?.identifier !== UID) {
        dataBuffer.push(jsonData);
        if (dataBuffer.length > MAX_BUFFERED_EVENTS) dataBuffer.shift();
        sendEvent();
        return;
      }

      // dashboard: the latest one to identify itself receives events
      consumerConnection = ws;

      sendEvent();
    });

    ws.on("close", () => {
      if (consumerConnection === ws) consumerConnection = null;
    });
  });
}
