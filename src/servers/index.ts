#!/usr/bin/env node
import { DEFAULT_DASHBOARD_PORT, DEFAULT_WS_PORT } from "../constants";
import { startInspectorServers } from "./start";

function readPort(name: string, fallback: number) {
  const args = process.argv.slice(2);
  const index = args.findIndex(
    (arg) => arg === name || arg.startsWith(`${name}=`),
  );
  if (index === -1) return fallback;

  const raw = args[index].includes("=")
    ? args[index].split("=")[1]
    : args[index + 1];
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    console.error(`next-inspect: invalid value for ${name}: ${raw}`);
    process.exit(1);
  }
  return port;
}

startInspectorServers(
  readPort("--ws-port", DEFAULT_WS_PORT),
  readPort("--dashboard-port", DEFAULT_DASHBOARD_PORT),
);
