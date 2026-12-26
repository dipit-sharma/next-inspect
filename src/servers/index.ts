#!/usr/bin/env node
import { startConsumerServer } from "./consumer-server";
import { startWebSocketServer } from "./ws-server";


startConsumerServer();
startWebSocketServer();
