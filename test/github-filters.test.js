'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { filterRepositoryData, filterSearchResults } = require('../services/github');

test('filterRepositoryData keeps the documented summary fields', () => {
  const filtered = filterRepositoryData({
    name: 'react',
    full_name: 'facebook/react',
    description: null,
    owner: { login: 'facebook', html_url: 'https://github.com/facebook' },
    stargazers_count: 100,
    forks_count: 20,
    watchers_count: 100,
    open_issues_count: 5,
    language: null,
    topics: ['ui'],
    created_at: '2013-05-24T16:15:54Z',
    updated_at: '2025-01-01T00:00:00Z',
    pushed_at: '2025-01-01T00:00:00Z',
    html_url: 'https://github.com/facebook/react',
    url: 'https://api.github.com/repos/facebook/react'
  });

  assert.equal(filtered.full_name, 'facebook/react');
  assert.equal(filtered.description, 'No description provided');
  assert.equal(filtered.language, 'Not specified');
  assert.deepEqual(filtered.stats, { stars: 100, forks: 20, watchers: 100, open_issues: 5 });
  assert.deepEqual(filtered.owner, { login: 'facebook', profile_url: 'https://github.com/facebook' });
});

test('filterRepositoryData handles empty input', () => {
  assert.equal(filterRepositoryData(null), null);
});

test('filterSearchResults handles missing items and maps items', () => {
  assert.deepEqual(filterSearchResults(null), { total_count: 0, items: [] });
  const result = filterSearchResults({
    total_count: 1,
    items: [{ name: 'react', full_name: 'facebook/react', owner: { login: 'facebook' } }]
  });
  assert.equal(result.total_count, 1);
  assert.equal(result.items[0].full_name, 'facebook/react');
});
