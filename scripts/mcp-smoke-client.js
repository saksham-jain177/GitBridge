#!/usr/bin/env node
'use strict';

/**
 * Manual smoke client: connects to a running GitBridge server as a real MCP
 * client and lists the tools (and optionally calls one).
 *
 *   node scripts/mcp-smoke-client.js [url] [owner/repo]
 *
 * Defaults to http://localhost:10001/mcp (the local server).
 */

const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

async function main() {
  const url = process.argv[2] || process.env.MCP_URL || 'http://localhost:10001/mcp';
  const repoArg = process.argv[3];

  const client = new Client({ name: 'gitbridge-smoke-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(url));
  await client.connect(transport);
  try {
    const info = client.getServerVersion();
    console.log(`Connected to ${info.name} ${info.version} at ${url}`);
    const { tools } = await client.listTools();
    console.log(`Tools (${tools.length}): ${tools.map((tool) => tool.name).join(', ')}`);

    if (repoArg) {
      const [owner, repo] = repoArg.split('/');
      if (!owner || !repo) throw new Error('Repository must be in owner/repo format');
      const result = await client.callTool({ name: 'get_repository', arguments: { owner, repo } });
      console.log(result.content.map((block) => block.text).join('\n'));
      if (result.isError) process.exitCode = 1;
    }
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('Smoke client failed:', error.message);
  process.exit(1);
});
