# Contributing to next-inspect

Thanks for your interest in improving next-inspect! Bug reports, feature ideas,
docs fixes and code are all welcome. This guide explains how to get set up and
how to get your change merged.

By participating in this project you agree to follow our
[Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- **Report a bug**: open an issue using the *Bug report* template.
- **Suggest a feature**: open an issue using the *Feature request* template.
  For larger changes, please discuss the idea in an issue before writing code.
- **Fix something**: look for issues labelled `good first issue` or
  `help wanted`, comment that you'd like to work on it, then open a pull request.
- **Improve the docs**: typos, clearer explanations and examples all help.

## Development setup

**Requirements:** Node.js 18 or newer, npm, and a Next.js app to test against.

```bash
git clone https://github.com/dipit-sharma/next-inspect.git
cd next-inspect
npm install
npm run build        # compile src/ to dist/
```

Useful scripts:

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run build`     | Compile TypeScript to `dist/`                |
| `npm run dev`       | Rebuild on every change (watch mode)         |
| `npm run typecheck` | Type-check the project without emitting      |
| `npm run clean`     | Delete `dist/`                               |

## Project layout

```
src/
  index.ts                   public entry point (exports registerNodeInterceptor)
  interceptor/
    interceptor.node.ts      hooks fetch (undici) and http/https via diagnostics_channel
    interceptor.edge.ts      edge runtime interceptor
    index.ts                 WebSocket client that sends events to the inspector server
    normalize.ts             helpers to normalise headers, URLs, bodies
  interfaces/
    types.ts                 shared types (TRequestData, ...)
  servers/
    index.ts                 CLI entry (`next-inspect` bin): starts both servers below
    ws-server.ts             WebSocket server on port 8080 (relays events to the dashboard)
    consumer-server.ts       HTTP server on port 3002 that serves the dashboard
    index.html, script.js    dashboard UI (waterfall, request list, filters)
```

**How data flows:** the Next.js process registers the interceptor → each
outgoing request is sent over WebSocket to `ws-server` (port 8080) → the
dashboard in the browser receives the events and renders them.

## Testing your changes in a Next.js app

1. Build the package (or keep `npm run dev` running):
   ```bash
   npm run build
   ```
2. Link it into a test Next.js app:
   ```bash
   # in next-inspect/
   npm link
   # in your Next.js app
   npm link @dipit_sharma/next-inspect
   ```
3. Register the interceptor in the app's `instrumentation.ts`:
   ```ts
   export async function register() {
     if (process.env.NEXT_RUNTIME === "nodejs") {
       const { registerNodeInterceptor } = await import(
         "@dipit_sharma/next-inspect"
       );
       registerNodeInterceptor(8080);
     }
   }
   ```
4. Start the inspector servers:
   ```bash
   node /path/to/next-inspect/dist/servers/index.js
   ```
5. Run `next dev` in your app, open the dashboard at http://localhost:3002,
   and load a page that makes server-side requests.

Please mention in your pull request which Next.js and Node.js versions you
tested with.

## Guidelines

- **Never break the host app.** The interceptor runs inside users' Next.js
  processes. Wrap inspector logic so that errors are swallowed, not thrown into
  the app.
- **Development only.** Features should not add overhead or behaviour in
  production builds.
- **Keep dependencies minimal.** Prefer Node.js built-ins; discuss new runtime
  dependencies in an issue first.
- **Match the existing style:** TypeScript, 2-space indentation, double quotes,
  small focused functions. Comment the *why*, not the *what*.
- Make sure `npm run typecheck` and `npm run build` pass before opening a PR.

## Commit messages

Write short, descriptive commit messages in the imperative mood. Using
[Conventional Commits](https://www.conventionalcommits.org/) prefixes is
encouraged:

```
feat: show response size in the request list
fix: ignore inspector's own WebSocket handshake
docs: add instrumentation example for Next 15
```

## Pull request process

1. Fork the repo and create a branch from `main`
   (e.g. `fix/ws-reconnect` or `feat/response-size`).
2. Keep each pull request focused on one change.
3. Fill in the pull request template, link the related issue
   (`Closes #123`), and add screenshots for UI changes.
4. A maintainer will review your PR. Please respond to feedback; once approved
   it will be merged.

## Reporting security issues

Please **do not** open a public issue for security vulnerabilities. Instead,
use GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)
on this repository.

## License

By contributing, you agree that your contributions will be licensed under the
[MIT License](https://opensource.org/licenses/MIT) that covers this project.
