import { WebSocketServer, type WebSocket } from "ws";

// unique identifier
const UID = "consumer-25012001";

// how many page snapshot bodies to keep in memory
const MAX_SNAPSHOTS = 20;
// events held while no dashboard is connected
const MAX_BUFFERED_EVENTS = 1000;

// to convert array buffer into readable data
function toText(data: ArrayBuffer) {
  const buffer = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
  return buffer.toString("utf8");
}

// creates a server and simply consumes and sends any message provided by the client
export function startWebSocketServer() {
  const wss = new WebSocketServer({
    port: 8080,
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

  let dataBuffer: any[] = [];
  let consumerConnection: WebSocket | null = null;

  // Page snapshot bodies are large: keep them here and only forward metadata.
  // The dashboard asks for a body when the user opens that snapshot.
  const snapshotBodies = new Map<string, { body: string; truncated: boolean }>();

  function storeSnapshot(jsonData: any) {
    let event: any;
    try {
      event = JSON.parse(jsonData.data);
    } catch {
      return jsonData;
    }
    if (event?.kind !== "page") return jsonData;

    const { body, ...meta } = event;
    snapshotBodies.set(event.id, {
      body: typeof body === "string" ? body : "",
      truncated: Boolean(event.truncated),
    });
    while (snapshotBodies.size > MAX_SNAPSHOTS) {
      // Map keeps insertion order, so the first key is the oldest
      snapshotBodies.delete(snapshotBodies.keys().next().value as string);
    }
    return { ...jsonData, data: JSON.stringify(meta) };
  }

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
        dataBuffer.push(storeSnapshot(jsonData));
        if (dataBuffer.length > MAX_BUFFERED_EVENTS) dataBuffer.shift();
        sendEvent();
        return;
      }

      // dashboard: the latest one to identify itself receives events
      consumerConnection = ws;

      if (jsonData.type === "get-snapshot") {
        const stored = snapshotBodies.get(jsonData.id);
        ws.send(
          JSON.stringify(
            stored
              ? { type: "snapshot-body", id: jsonData.id, ...stored }
              : { type: "snapshot-body", id: jsonData.id, error: "expired" },
          ),
        );
        return;
      }

      sendEvent();
    });

    ws.on("close", () => {
      if (consumerConnection === ws) consumerConnection = null;
    });
  });
}
