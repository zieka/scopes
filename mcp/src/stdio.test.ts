import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { beforeAll, expect, onTestFinished, test } from 'vitest';
import pkg from '../package.json' with { type: 'json' };
import { analyze, at, flatImage } from './fixtures';

const bundle = fileURLToPath(new URL('../dist/index.js', import.meta.url));
beforeAll(async () => {
  await flatImage(64, 32, [37, 99, 235]).png().toFile(at('small.png'));
});

const initialize = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '0.0.0' } },
};
const call = (id: number, name: string) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name: 'scopes_analyze_image', arguments: { path: at(name) } },
});

/** Runs the bundle with raw pipes. The SDK client skips non-protocol stdout lines, so only a raw read sees them. */
function startServer() {
  const child = spawn('node', [bundle]);
  // A failed or timed-out test must not leave the server running.
  onTestFinished(() => void child.kill());
  let stdout = '';
  let stderr = '';
  let onOutput = () => {};
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
    onOutput();
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  const closed = new Promise<number | null>((done) => child.on('close', done));
  return {
    send: (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`),
    answered: (...ids: number[]) =>
      new Promise<void>((done) => {
        onOutput = () => {
          if (ids.every((id) => stdout.includes(`"id":${id}`))) done();
        };
        onOutput();
      }),
    async finish() {
      child.stdin.end();
      return { code: await closed, lines: stdout.split('\n').filter(Boolean), stderr };
    },
  };
}

const isProtocol = (line: string) => {
  try {
    return JSON.parse(line).jsonrpc === '2.0';
  } catch {
    return false;
  }
};

test('the built server answers over stdio under Node', async () => {
  const client = new Client({ name: 'stdio-test', version: '0.0.0' });
  onTestFinished(() => client.close());
  await client.connect(new StdioClientTransport({ command: 'node', args: [bundle] }));
  expect(client.getServerVersion()).toMatchObject({ name: 'scopes', version: pkg.version });
  expect(JSON.parse((await analyze(client, at('small.png'))).text).v).toBe(1);
});

test('the built server writes only protocol messages to stdout, and exits when stdin closes', async () => {
  const server = startServer();
  server.send(initialize);
  server.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  server.send(call(2, 'small.png'));
  server.send(call(3, 'nope.png'));
  // Both, because closing stdin drops a call still in flight.
  await server.answered(2, 3);
  const { code, lines } = await server.finish();
  expect(lines.filter((line) => !isProtocol(line))).toEqual([]);
  expect(lines.map((line) => JSON.parse(line).id).sort()).toEqual([1, 2, 3]);
  expect(code).toBe(0);
});

test('the built server reports a malformed message on stderr and keeps serving', async () => {
  const server = startServer();
  // JSON, but not JSON-RPC. A line that is not JSON at all is dropped inside the SDK and never reported.
  server.send({ hello: 'world' });
  server.send(initialize);
  await server.answered(1);
  const { code, lines, stderr } = await server.finish();
  expect(stderr).toMatch(/^scopes-mcp: /m);
  expect(lines.filter((line) => !isProtocol(line))).toEqual([]);
  expect(code).toBe(0);
});
