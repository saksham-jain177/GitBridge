'use strict';

/**
 * In-process tests for the MCP server factory using the SDK's in-memory
 * transport and a fake GitHub service. Covers the success shape of all three
 * tools without touching the network.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { createMcpServer } = require('../services/mcpServer');

const SAMPLE_REPO = {
  name: 'GitBridge',
  full_name: 'saksham-jain177/GitBridge',
  description: 'AI-powered GitHub repository analyzer using MCP',
  owner: { login: 'saksham-jain177', profile_url: 'https://github.com/saksham-jain177' },
  stats: { stars: 2, forks: 0, watchers: 2, open_issues: 0 },
  language: 'JavaScript',
  topics: ['mcp', 'github'],
  dates: { created_at: 'n/a', updated_at: 'n/a', pushed_at: 'n/a' },
  urls: { html_url: 'https://github.com/saksham-jain177/GitBridge', api_url: 'https://api.github.com/repos/saksham-jain177/GitBridge' }
};

function fakeGithub(overrides = {}) {
  const calls = [];
  return {
    calls,
    async searchRepositories(args) {
      calls.push(['searchRepositories', args]);
      return { total_count: 1, items: [SAMPLE_REPO] };
    },
    async getRepository(owner, repo) {
      calls.push(['getRepository', owner, repo]);
      return SAMPLE_REPO;
    },
    async getReadme(owner, repo) {
      calls.push(['getReadme', owner, repo]);
      return { content: '# GitBridge\n\nREADME body\n' };
    },
    ...overrides
  };
}

async function connect(github) {
  const server = createMcpServer(github);
  const client = new Client({ name: 'gitbridge-unit-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, server };
}

test('tools return the previous text-content shapes', async (t) => {
  const github = fakeGithub();
  const { client, server } = await connect(github);
  t.after(() => client.close().then(() => server.close()));

  const search = await client.callTool({ name: 'search_repositories', arguments: { query: 'mcp', sort: 'stars', order: 'desc' } });
  assert.equal(search.isError, undefined);
  assert.deepEqual(JSON.parse(search.content[0].text), { total_count: 1, items: [SAMPLE_REPO] });
  assert.deepEqual(github.calls[0], ['searchRepositories', { query: 'mcp', sort: 'stars', order: 'desc' }]);

  const repo = await client.callTool({ name: 'get_repository', arguments: { owner: 'saksham-jain177', repo: 'GitBridge' } });
  assert.equal(repo.isError, undefined);
  assert.deepEqual(JSON.parse(repo.content[0].text), SAMPLE_REPO);

  // get_readme returns the raw markdown, as before.
  const readme = await client.callTool({ name: 'get_readme', arguments: { owner: 'saksham-jain177', repo: 'GitBridge' } });
  assert.equal(readme.isError, undefined);
  assert.equal(readme.content[0].text, '# GitBridge\n\nREADME body\n');
});

test('service errors become MCP tool errors', async (t) => {
  const github = fakeGithub({
    async getRepository() {
      throw { code: -32001, message: 'Repository nope/nope not found on GitHub.' };
    }
  });
  const { client, server } = await connect(github);
  t.after(() => client.close().then(() => server.close()));

  const result = await client.callTool({ name: 'get_repository', arguments: { owner: 'nope', repo: 'nope' } });
  assert.equal(result.isError, true);
  assert.equal(result.content[0].text, 'Error calling get_repository: Repository nope/nope not found on GitHub.');
});

test('input schema is enforced', async (t) => {
  const { client, server } = await connect(fakeGithub());
  t.after(() => client.close().then(() => server.close()));

  const badEnum = await client.callTool({ name: 'search_repositories', arguments: { query: 'x', sort: 'newest' } });
  assert.equal(badEnum.isError, true);
  assert.match(badEnum.content[0].text, /validation|enum|sort/i);

  const missingArg = await client.callTool({ name: 'get_repository', arguments: { owner: 'only-owner' } });
  assert.equal(missingArg.isError, true);
  assert.match(missingArg.content[0].text, /validation|required|repo/i);
});
