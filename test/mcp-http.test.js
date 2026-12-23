'use strict';

/**
 * End-to-end tests: spawn the real Express server on an OS-assigned port and
 * talk to /mcp with the official MCP SDK client (Streamable HTTP transport).
 * No GitHub token is configured, so tool calls fail before any network call.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const REPO_ROOT = path.join(__dirname, '..');
const EXPECTED_TOOLS = ['search_repositories', 'get_repository', 'get_readme'];

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['index.js'], {
      cwd: REPO_ROOT,
      env: { ...process.env, PORT: '0', GITHUB_TOKEN: '' },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let output = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Server did not start in time. Output:\n${output}`));
    }, 15000);

    const onData = (chunk) => {
      output += chunk.toString();
      const match = output.match(/started on port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve({ child, port: Number(match[1]) });
      }
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}. Output:\n${output}`));
    });
  });
}

function stopServer(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', () => resolve());
    child.kill();
    setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
    }, 3000).unref();
  });
}

test('GitBridge MCP server over Streamable HTTP', async (t) => {
  const { child, port } = await startServer();
  t.after(() => stopServer(child));
  const baseUrl = `http://127.0.0.1:${port}`;

  await t.test('GET / returns the landing page', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /GitHub Repository Analyzer MCP Server/);
  });

  await t.test('GET /mcp describes the endpoint', async () => {
    const res = await fetch(`${baseUrl}/mcp`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.name, 'gitbridge-mcp');
    assert.equal(body.transport, 'streamable-http');
    assert.deepEqual(body.tools.map((tool) => tool.name), EXPECTED_TOOLS);
  });

  await t.test('streamable HTTP requires both Accept types', async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
    });
    assert.equal(res.status, 406);
  });

  await t.test('legacy hand-rolled methods are rejected', async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'get_repository', params: { owner: 'a', repo: 'b' } })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.error.code, -32601);
  });

  await t.test('SDK client: initialize, tools/list, tools/call', async () => {
    const client = new Client({ name: 'gitbridge-test-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`));
    await client.connect(transport);
    try {
      assert.equal(client.getServerVersion().name, 'gitbridge-mcp');
      assert.equal(client.getServerVersion().version, '1.0.0');
      assert.ok(client.getServerCapabilities().tools, 'server advertises the tools capability');

      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((tool) => tool.name).sort(), [...EXPECTED_TOOLS].sort());

      const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
      assert.deepEqual(byName.search_repositories.inputSchema.required, ['query']);
      assert.deepEqual(byName.get_repository.inputSchema.required, ['owner', 'repo']);
      assert.deepEqual(byName.get_readme.inputSchema.required, ['owner', 'repo']);
      for (const tool of tools) {
        assert.equal(tool.annotations.readOnlyHint, true);
        assert.equal(tool.annotations.openWorldHint, true);
      }

      // No token in the test env: the tool must report an MCP tool error, not crash.
      const result = await client.callTool({
        name: 'get_repository',
        arguments: { owner: 'saksham-jain177', repo: 'GitBridge' }
      });
      assert.equal(result.isError, true);
      assert.match(result.content[0].text, /No GitHub token configured/);

      // Missing required argument is rejected by schema validation (tool error, not a crash).
      const invalid = await client.callTool({ name: 'get_readme', arguments: { owner: 'saksham-jain177' } });
      assert.equal(invalid.isError, true);
      assert.match(invalid.content[0].text, /validation|required|repo/i);
    } finally {
      await client.close();
    }
  });
});
