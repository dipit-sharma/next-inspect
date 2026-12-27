import { DEFAULT_WS_PORT } from "../constants";
import {
  TFetchLike,
  TInspectorEvent,
  TInterceptorConfig,
} from "../interfaces/types";
import {
  normalizeHeaders,
  normalizeRequestBody,
  normalizeRequestMethod,
  normalizeRequestUrl,
} from "./normalize";

// export function createClientEvent(
//   input: string | URL | Request,
//   init: RequestInit | undefined,
//   config: TInterceptorConfig,
// ) {
//   const headers = normalizeHeaders(
//     init?.headers ?? (input instanceof Request ? input.headers : undefined),
//   );
//   return {
//     id: `${Date.now()}`,
//     timestamp: Date.now(),
//     method: normalizeRequestMethod(input, init),
//     url: normalizeRequestUrl(input),
//     headers,
//     data: normalizeRequestBody(input, init),
//     identifier: config.identifier,
//   };
// }

const MAX_QUEUE = 1000;
const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;

export function connectServer(port = DEFAULT_WS_PORT) {
  const url = `ws://localhost:${port}/`;
  const queue: string[] = [];
  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = MIN_RETRY_MS;

  function flush() {
    while (socket && socket.readyState === WebSocket.OPEN && queue.length) {
      try {
        socket.send(
          JSON.stringify({
            identifier: "producer",
            data: queue[0],
          }),
        );
        queue.shift();
      } catch {
        return;
      }
    }
  }

  function scheduleReconnect() {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connect();
    }, retryDelay);
    // don't keep the Next.js process alive just to reconnect
    (retryTimer as any).unref?.();
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
  }

  function connect() {
    if (
      socket &&
      (socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN)
    ) {
      return;
    }
    try {
      socket = new WebSocket(url);
    } catch {
      socket = null;
      scheduleReconnect();
      return;
    }
    socket.addEventListener("open", () => {
      retryDelay = MIN_RETRY_MS;
      flush();
    });
    socket.addEventListener("error", () => {
      // a "close" event always follows; reconnect is handled there
    });
    socket.addEventListener("close", () => {
      socket = null;
      if (queue.length) scheduleReconnect();
    });
  }

  return function emit(data: TInspectorEvent) {
    if (queue.length >= MAX_QUEUE) queue.shift(); // drop oldest
    queue.push(JSON.stringify(data));
    if (socket?.readyState === WebSocket.OPEN) {
      flush();
    } else if (!retryTimer) {
      connect();
    }
  };
}

// export function interceptor(fn: TFetchLike, config: TInterceptorConfig) {
//   return function (
//     this: ThisParameterType<TFetchLike>,
//     ...args: Parameters<TFetchLike>
//   ): ReturnType<TFetchLike> {
//     const payload = createClientEvent(...args, config);

//     return fn.apply(this, args);
//   };
// }
