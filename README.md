# GitHub Repository Analyzer MCP Server

A Model Context Protocol (MCP) server that enables AI assistants to analyze GitHub repositories. This server provides structured access to GitHub repository data, allowing AI models to perform detailed analysis of software projects.

The MCP layer is built on the official [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) (`McpServer` + Streamable HTTP transport), so any MCP-compatible client can connect with standard client configuration.

## Live Demo

🚀 Try it out: [GitBridge Live Demo](https://gitbridge-mib3.onrender.com/)

The live demo allows you to:

- Explore GitHub repository data through the MCP interface
- Test repository analysis capabilities
- Try different query parameters

The Render free instance sleeps when idle, so the first request can take 15–20 seconds.

## Features

- **Repository Analysis**: Fetch detailed information about any public GitHub repository
- **Search Capabilities**: Search across GitHub repositories
- **README Access**: Retrieve repository README content
- **AI Integration**: Ready for integration with AI assistants via MCP
- **Standard MCP**: Streamable HTTP transport, stateless (one JSON response per request, no session to keep alive)

## Architecture

```text
┌─────────────┐      ┌───────────────┐      ┌─────────────┐
│             │      │               │      │             │
│   AI Model  │◄────►│   MCP Server  │◄────►│  GitHub API │
│             │      │               │      │             │
└─────────────┘      └───────────────┘      └─────────────┘
```

- `index.js` — Express app: landing page, `/health`, `/analyze-repo` (OpenRouter), mounts `/mcp`
- `routes/mcp.js` — MCP endpoint (Streamable HTTP, stateless)
- `services/mcpServer.js` — registers the three tools on an `McpServer`
- `services/github.js` — GitHub REST API calls and response filtering

## Prerequisites

- Node.js (v18 or higher; tested on v22)
- npm (Node Package Manager)
- GitHub Personal Access Token (required for every tool call)

## Installation

1. Clone the repository:

    ```bash
    git clone https://github.com/saksham-jain177/GitBridge.git
    ```

2. Install dependencies:

    ```bash
    npm install
    ```

3. Create a `.env` file in the root directory:

    ```bash
    GITHUB_TOKEN=your_github_personal_access_token
    PORT=10001
    ```

## Usage

1. Start the MCP server:

    ```bash
    npm start
    ```

2. For development with auto-restart on file changes:

    ```bash
    npm run dev
    ```

3. The server will be running at `http://localhost:10001`

### Available Endpoints

- `GET /`: landing page with an interactive repository tester
- `GET /health`: health check (`Accept: application/json` for JSON)
- `GET /mcp`: describes the MCP endpoint (server name, transport, tool names) — not an MCP method
- `POST /mcp`: MCP Streamable HTTP endpoint. Send standard JSON-RPC 2.0 requests (`initialize`, `notifications/initialized`, `tools/list`, `tools/call`, `ping`) with `Content-Type: application/json` and `Accept: application/json, text/event-stream`. Responses are plain JSON (`application/json`). Other HTTP methods on `/mcp` return `405`.
- `POST /analyze-repo`: optional OpenRouter-backed free-form analysis (needs `OPENROUTER_API_KEY`)

### Available Tools

All tools are read-only (`readOnlyHint: true`, `openWorldHint: true`) and return a single text content block.

1. **search_repositories**
   - Search GitHub repositories
   - Arguments: `query` (required), `sort` (`stars` | `forks` | `updated`, default `stars`), `order` (`desc` | `asc`, default `desc`)
   - Result: JSON `{ total_count, items: [...] }` with filtered repository summaries

2. **get_repository**
   - Get detailed repository information
   - Arguments: `owner` (required), `repo` (required)
   - Result: JSON repository summary (name, description, owner, stats, language, topics, dates, urls)

3. **get_readme**
   - Get repository README content
   - Arguments: `owner` (required), `repo` (required)
   - Result: raw README markdown as text

Tool failures (missing token, unknown repository, GitHub API errors) are returned as MCP tool results with `isError: true` and a readable message, not as transport errors.

## Integration with AI Assistants

This MCP server is designed to work with AI assistants through the Model Context Protocol. When integrated with Claude, Cursor IDE, or similar AI assistants, it enables:

1. Dynamic repository analysis based on user input
2. Real-time data fetching from GitHub
3. Structured response generation

The hosted endpoint is `https://gitbridge-mib3.onrender.com/mcp`; locally it is `http://localhost:10001/mcp`. The server is stateless over Streamable HTTP, so point the client at the URL directly — no command, no API key on the client side.

### Cursor IDE Integration

Create or edit `~/.cursor/mcp.json` (Windows: `C:\Users\<username>\.cursor\mcp.json`) and add:

```json
{
  "mcpServers": {
    "gitbridge": {
      "url": "https://gitbridge-mib3.onrender.com/mcp"
    }
  }
}
```

Restart Cursor, then ask it about a GitHub repository. The root page of the server also has a "Get Repository Details" tester that calls the same endpoint.

### Claude Code Integration

```bash
claude mcp add --transport http gitbridge https://gitbridge-mib3.onrender.com/mcp
```

### Claude Desktop Integration

Claude Desktop launches local stdio servers, so bridge the hosted HTTP endpoint with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote). In `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "gitbridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://gitbridge-mib3.onrender.com/mcp"]
    }
  }
}
```

### Raw HTTP check

```bash
curl -s -X POST https://gitbridge-mib3.onrender.com/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl","version":"1.0.0"}}}'
```

To call a tool, send `initialize` first (the server is stateless, so no session id is needed), then:

```bash
curl -s -X POST https://gitbridge-mib3.onrender.com/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_repository","arguments":{"owner":"microsoft","repo":"vscode"}}}'
```

## Example Interaction

```text
User: Tell me about the microsoft/vscode repository
Assistant: The microsoft/vscode repository is the official repository for Visual Studio Code, a popular open-source code editor developed by Microsoft.

Repository details:
- Description: Visual Studio Code
- Stars: 150K+
- Language: TypeScript
- Created: September 2015
- Last updated: [recent date]
```

## MCP Protocol Notes

- Transport: Streamable HTTP, stateless mode (`sessionIdGenerator: undefined`, JSON responses). Every `POST /mcp` creates a fresh `McpServer` and transport and closes both when the response ends.
- The legacy hand-rolled JSON-RPC methods (`rpc.discover`, direct `get_repository` / `search_repositories` / `get_readme` method calls, `schema`, SSE `mcp.status` / `mcp.tools` / `mcp.ping` messages) were removed. Clients must use `initialize`, `tools/list` and `tools/call` from the MCP specification.
- Server name/version: `gitbridge-mcp` `1.0.0`.

## Development

To modify or extend the server:

1. Add new tools in `services/mcpServer.js` (register with `server.registerTool`)
2. Implement corresponding services in `services/github.js`
3. Add tests in `test/`

### Tests

```bash
npm test
```

Runs `node --test` over `test/*.test.js` (no network or GitHub token needed):

- `test/mcp-http.test.js` spawns the real server on an OS-assigned port and uses the official MCP SDK client to check `initialize`, `tools/list` (3 tools, required arguments, annotations) and `tools/call` error handling
- `test/mcp-tools.test.js` exercises the tools in-process with a fake GitHub service
- `test/github-filters.test.js` unit-tests the response filters

To smoke-test a running server with a real SDK client:

```bash
npm run test:tools -- https://gitbridge-mib3.onrender.com/mcp
# or, with a repository argument:
npm run test:tools -- http://localhost:10001/mcp microsoft/vscode
```

## Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request
