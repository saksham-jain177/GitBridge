# Setting Up GitBridge MCP Server with Cursor IDE

This guide explains how to connect Cursor IDE to the GitBridge MCP server.

GitBridge speaks MCP over Streamable HTTP, so Cursor connects to it as a remote
("URL") MCP server. You start the server yourself (locally) or use the hosted
instance; Cursor needs a URL, not a command.

## Prerequisites

- Cursor IDE with MCP support
- Either network access to `https://gitbridge-mib3.onrender.com/mcp` or a local
  checkout with Node.js 18+ (`npm install`, `GITHUB_TOKEN` in `.env`)

## Option 1: Hosted server (no local setup)

Create `~/.cursor/mcp.json` (Windows: `C:\Users\<username>\.cursor\mcp.json`):

```json
{
  "mcpServers": {
    "gitbridge": {
      "url": "https://gitbridge-mib3.onrender.com/mcp"
    }
  }
}
```

Restart Cursor. The first tool call after the Render instance has been idle can
take 15–20 seconds while it wakes up.

## Option 2: Local server

1. Start the server from the repository root:

   ```bash
   # Windows
   start-mcp-server.bat
   # macOS/Linux
   ./start-mcp-server.sh
   # or directly
   npm start
   ```

   The server listens on `PORT` (default `10001`) and prints the port it bound to.

2. Point Cursor at it:

   ```json
   {
     "mcpServers": {
       "gitbridge": {
         "url": "http://localhost:10001/mcp"
       }
     }
   }
   ```

   `gitbridge-mcp.json` in this repository is the same local config, and
   `gitbridge-mcp-hosted.json` is the hosted one.

3. Restart Cursor.

## Verifying the server without Cursor

```bash
# Endpoint description (name, transport, tool names)
curl -s http://localhost:10001/mcp

# Real MCP client smoke test (initialize + tools/list, optional repository)
node scripts/mcp-smoke-client.js http://localhost:10001/mcp microsoft/vscode
```

## Troubleshooting

- **"No tools available" in Cursor**: the server must be reachable at the URL
  from Cursor's machine; check `curl -s <url>` returns the JSON description.
- **401/403 or tool errors mentioning GITHUB_TOKEN**: the server needs a valid
  `GITHUB_TOKEN` in its `.env` for any tool call.
- **Tool calls fail with 406**: the client must send
  `Accept: application/json, text/event-stream` (every standard MCP client does;
  hand-written curl calls must add it).
- **Port already in use**: the server tries `PORT+1` and logs the port it bound to.

## Additional Resources

- [Model Context Protocol Documentation](https://modelcontextprotocol.io/introduction)
- [Cursor MCP Documentation](https://docs.cursor.com/context/model-context-protocol)
