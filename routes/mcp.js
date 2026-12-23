'use strict';

/**
 * MCP endpoint mounted at /mcp.
 *
 * Uses the official @modelcontextprotocol/sdk with the Streamable HTTP
 * transport in stateless mode: every POST gets a fresh McpServer +
 * transport and returns a single JSON response (no SSE session to keep
 * alive, which suits serverless/ Render deployments and the browser tester).
 *
 * Supported methods: initialize, notifications/initialized, tools/list,
 * tools/call, ping. GET /mcp returns a small JSON description of the
 * endpoint for humans and health checks.
 */

const express = require('express');
const router = express.Router();
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { SERVER_INFO, TOOL_SUMMARY, createMcpServer } = require('../services/mcpServer');

function internalErrorResponse(body) {
  return {
    jsonrpc: '2.0',
    id: body && body.id !== undefined ? body.id : null,
    error: {
      code: -32603,
      message: 'Internal server error'
    }
  };
}

// Endpoint description (not part of the MCP protocol itself).
router.get('/', (req, res) => {
  res.json({
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    transport: 'streamable-http',
    endpoint: '/mcp',
    tools: TOOL_SUMMARY,
    usage: 'POST JSON-RPC 2.0 requests (initialize, tools/list, tools/call) to /mcp with Accept: application/json, text/event-stream'
  });
});

// Streamable HTTP transport (stateless): one server instance per request.
router.post('/', async (req, res) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });

  res.on('close', () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP request failed:', error);
    if (!res.headersSent) {
      res.status(500).json(internalErrorResponse(req.body));
    }
  }
});

// Stateless mode has no server-initiated SSE stream (GET) or sessions (DELETE).
router.all('/', (req, res) => {
  res.set('Allow', 'GET, POST');
  res.status(405).json({
    jsonrpc: '2.0',
    id: null,
    error: {
      code: -32000,
      message: `Method ${req.method} is not supported on /mcp; use POST for MCP requests`
    }
  });
});

module.exports = router;
