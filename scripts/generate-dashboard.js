#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const SERVERS_DIR = path.join(__dirname, "..", "src", "servers");
const HTML_PATH = path.join(SERVERS_DIR, "index.html");
const SCRIPT_PATH = path.join(SERVERS_DIR, "script.js");
const OUT_PATH = path.join(SERVERS_DIR, "dashboard-html.ts");

const SCRIPT_TAG = '<script src="./script.js"></script>';
const WS_PORT_PLACEHOLDER = "{{NEXT_INSPECT_WS_PORT}}";

function indent(text, pad) {
  return text
    .split("\n")
    .map((line) => (line ? pad + line : line))
    .join("\n");
}

// make text safe inside a JS template literal
function escapeTemplate(text) {
  return text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
}

const html = fs.readFileSync(HTML_PATH, "utf8");
const script = fs.readFileSync(SCRIPT_PATH, "utf8").trimEnd();

if (!html.includes(SCRIPT_TAG)) {
  throw new Error(`generate-dashboard: ${SCRIPT_TAG} not found in index.html`);
}
if (/<\/script/i.test(script)) {
  throw new Error("generate-dashboard: script.js must not contain </script");
}

const inlined =
  `<script>\n      window.__NEXT_INSPECT_WS_PORT__ = ${WS_PORT_PLACEHOLDER};\n    </script>\n` +
  `    <script>\n${indent(script, "      ")}\n    </script>`;
const dashboard = html.replace(SCRIPT_TAG, () => inlined);

const output = `// GENERATED FILE, DO NOT EDIT.
// Source: src/servers/index.html + src/servers/script.js
// Regenerate with: npm run generate:dashboard

export const WS_PORT_PLACEHOLDER = ${JSON.stringify(WS_PORT_PLACEHOLDER)};

export const dashboardHtml = \`${escapeTemplate(dashboard)}\`;
`;

fs.writeFileSync(OUT_PATH, output);
console.log(`generate-dashboard: wrote ${path.relative(process.cwd(), OUT_PATH)}`);
