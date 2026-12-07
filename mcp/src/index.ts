#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server';

serveStdio(createServer, {
  // stderr, because stdout is the protocol channel.
  onerror: (error) => console.error(`scopes-mcp: ${error.message}`),
});
