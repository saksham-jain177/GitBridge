'use strict';

/**
 * MCP server definition built on the official @modelcontextprotocol/sdk.
 *
 * The three tools wrap services/github.js and keep the response shapes the
 * previous hand-rolled JSON-RPC implementation returned: a single text content
 * block (pretty-printed JSON for search/get_repository, raw markdown for
 * get_readme) and isError: true on failure.
 */

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const githubService = require('./github');

const SERVER_INFO = {
  name: 'gitbridge-mcp',
  version: '1.0.0'
};

// Lightweight descriptions used by GET /mcp (human/browser discovery).
const TOOL_SUMMARY = [
  { name: 'search_repositories', description: 'Search for GitHub repositories' },
  { name: 'get_repository', description: 'Get repository details' },
  { name: 'get_readme', description: 'Get README.md content from a repository' }
];

function textResult(text) {
  return { content: [{ type: 'text', text }] };
}

function errorResult(toolName, error) {
  return {
    content: [{ type: 'text', text: `Error calling ${toolName}: ${error.message || 'Unknown error'}` }],
    isError: true
  };
}

/**
 * Create a fresh MCP server instance with the three GitHub tools registered.
 * @param {object} github - GitHub service implementation (injectable for tests)
 * @returns {McpServer}
 */
function createMcpServer(github = githubService) {
  const server = new McpServer(SERVER_INFO);

  server.registerTool(
    'search_repositories',
    {
      title: 'Search GitHub Repositories',
      description: 'Search for GitHub repositories',
      inputSchema: {
        query: z.string().describe('GitHub repository search query'),
        sort: z.enum(['stars', 'forks', 'updated']).optional().describe('Sort field'),
        order: z.enum(['desc', 'asc']).optional().describe('Sort order')
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true
      }
    },
    async ({ query, sort, order }) => {
      try {
        const results = await github.searchRepositories({ query, sort, order });
        return textResult(JSON.stringify(results, null, 2));
      } catch (error) {
        return errorResult('search_repositories', error);
      }
    }
  );

  server.registerTool(
    'get_repository',
    {
      title: 'Get GitHub Repository',
      description: 'Get repository details',
      inputSchema: {
        owner: z.string().describe('Repository owner (user or organisation)'),
        repo: z.string().describe('Repository name')
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true
      }
    },
    async ({ owner, repo }) => {
      try {
        const repoData = await github.getRepository(owner, repo);
        return textResult(JSON.stringify(repoData, null, 2));
      } catch (error) {
        return errorResult('get_repository', error);
      }
    }
  );

  server.registerTool(
    'get_readme',
    {
      title: 'Get Repository README',
      description: 'Get README.md content from a repository',
      inputSchema: {
        owner: z.string().describe('Repository owner (user or organisation)'),
        repo: z.string().describe('Repository name')
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true
      }
    },
    async ({ owner, repo }) => {
      try {
        const readmeData = await github.getReadme(owner, repo);
        return textResult(readmeData.content || JSON.stringify(readmeData, null, 2));
      } catch (error) {
        return errorResult('get_readme', error);
      }
    }
  );

  return server;
}

module.exports = {
  SERVER_INFO,
  TOOL_SUMMARY,
  createMcpServer
};
