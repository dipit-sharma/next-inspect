# next-inspect

Inpect the server side network calls on Next Js. 
- npm link - [https://www.npmjs.com/package/@dipit_sharma/next-inspect](https://www.npmjs.com/package/@dipit_sharma/next-inspect)
- Website - [https://dipit-sharma.github.io/next-inspect/](https://dipit-sharma.github.io/next-inspect/)

**CAVEAT** - Run this package only in dev environment.

Demo:
![Demo GIF](./media/media_demo-video.gif)

## Why

Next JS is a really. great framework to serve websites with SSR, SSG, CSR etc. But while developement, a lot of times developer wants to see whats happening on the server. The developer has no clue what are the apis being called, what is actually being cached and how their SSR page looks like.

Next JS provide ways to intercept requests using open-telemetry, but those are heavy packages and they dont visually display what is happening on the server.

next-inspect is a lightweight pacakge which provides a inspect dashboard for your server.

## Features

- Live waterfall (similar to browser waterfall)
- Status, timing (TTFB, duration) and headers for each request
- Request filtering
- Copy cURL, or replay the requests in your browser

## Requirements

Node ≥ 18, the Next.js versions you support, Node.js runtime only (no edge yet)

## Installation

`npm install -D @dipit_sharma/next-inspect`

## Quick Start

1. Add `instrumentation.ts`:

```ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNodeInterceptor } =
      await import("@dipit_sharma/next-inspect");
    registerNodeInterceptor();
  }
}
```

2. Run `next dev`, then open the dashboard at http://localhost:3002

The inspector servers (a WebSocket relay and the dashboard) start automatically inside the Next.js process. They are never started when `NODE_ENV` is `production`.

<img src="./media/terminal-ss.png" alt="termial-screen-shot" width="300px">

## Ports

next-inspect uses two ports:

| Port           | Default | Purpose                                                    |
| -------------- | ------- | ---------------------------------------------------------- |
| WebSocket port | `8080`  | The interceptor sends captured requests to the dashboard over this port |
| Dashboard port | `3002`  | Serves the dashboard UI                                    |

If either default is taken, pass unused ports to `registerNodeInterceptor`:

```ts
registerNodeInterceptor({
  wsPort: 9090, // default 8080
  dashboardPort: 4000, // default 3002
});
```

Passing a number sets only the WebSocket port: `registerNodeInterceptor(9090)`.

### Options

| Option          | Type      | Default | Description                                                      |
| --------------- | --------- | ------- | ---------------------------------------------------------------- |
| `wsPort`        | `number`  | `8080`  | Port for the WebSocket relay                                     |
| `dashboardPort` | `number`  | `3002`  | Port for the dashboard                                           |
| `startServers`  | `boolean` | `true`  | Start the WebSocket relay and dashboard inside the Next.js process |

### Running the inspector separately

To run the inspector in its own terminal instead of inside Next.js, set `startServers: false` and start it with the CLI:

```ts
registerNodeInterceptor({ wsPort: 9090, startServers: false });
```

```sh
npx next-inspect --ws-port 9090 --dashboard-port 4000
```

Both flags are optional (defaults `8080` and `3002`) and also accept the `--ws-port=9090` form. The `--ws-port` value must match the `wsPort` passed to `registerNodeInterceptor`.
