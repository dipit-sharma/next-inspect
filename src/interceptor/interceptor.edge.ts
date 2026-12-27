// this file is not being used yet

const KEY = Symbol.for("my-inspector.edge");

export function registerEdgeInterceptor() {
  const g = globalThis as any;
  if (g[KEY]) return;
  g[KEY] = true;

  const originalFetch: typeof fetch = g.fetch;

  g.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
    const req = new Request(input, init);
    const id = crypto.randomUUID();
    const start = Date.now();

    try {
      const res = await originalFetch(input as any, init);
      // clone so the app's body stream is untouched; read the copy without blocking the caller
      res
        .clone()
        .text()
        .then((body) =>
          report(originalFetch, {
            id,
            method: req.method,
            url: req.url,
            status: res.status,
            duration: Date.now() - start,
            body,
          }),
        )
        .catch(() => {});
      return res;
    } catch (err) {
      report(originalFetch, {
        id,
        method: req.method,
        url: req.url,
        error: String(err),
        duration: Date.now() - start,
      });
      throw err;
    }
  };
}

function report(f: typeof fetch, evt: unknown) {
  // must use the ORIGINAL fetch, or you'll intercept your own reporting call forever
  f(process.env.INSPECTOR_URL!, {
    method: "POST",
    body: JSON.stringify(evt),
  }).catch(() => {});
}
