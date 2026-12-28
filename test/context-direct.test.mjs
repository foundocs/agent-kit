import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { projectTools } from '../src/project-tools.mjs';
import { install, UUID } from '../src/setup.mjs';

const question = 'What is the retention period?';
const excerpt = 'Keep records for 28 days.';
const path = 'docs/retention.md';
const endpoint = 'https://example.test/mcp';

async function lookup(t, { experimental = false, semanticHit = true, ranked = true, flags, query = question } = {}) {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'foundocs-direct-')));
  t.after(() => rm(base, { recursive: true, force: true }));
  const root = join(base, 'project'), storageDir = join(base, 'private');
  const projectId = randomUUID(), workspaceId = randomUUID();
  await mkdir(root);
  await install(root, {
    version: 1, client: 'codex', projectId, workspaceId, attemptId: randomUUID(), code: 'private_context_test_code',
    exchangeUrl: 'https://example.test/exchange', mcpUrl: endpoint,
  }, {
    storageDir, probeClient: async () => ({}), diagnose: async () => ({}),
    fetch: async () => Response.json({ value: 'private_context_test_key', projectId, workspaceId }),
  });
  if (experimental) await writeFile(join(root, 'foundocs.json'), JSON.stringify({ project_id: projectId, experimental }));

  // Advertise both indexes so a needless discovery call cannot hide behind a missing capability.
  const tools = ['get_rules_index', 'get_project_context', 'semantic_search_docs', 'explore_docs'].map(name => ({
    name, inputSchema: { type: 'object' },
    ...(name === 'explore_docs' && ranked && { description: 'evidence --ranked --focus' }),
  }));
  const calls = [], methods = [], unexpectedUrls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    // The update check swallows errors, so record any registry access before rejecting it.
    if (String(url) !== endpoint) {
      unexpectedUrls.push(String(url));
      throw new Error('Unexpected network request');
    }
    if (init.method !== 'POST') return new Response(null, { status: 405 });
    const { id, method, params } = JSON.parse(init.body);
    if (method.startsWith('notifications/')) return new Response(null, { status: 202 });
    methods.push(method);
    let result;
    if (method === 'initialize') {
      result = { protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'direct', version: '1' } };
    } else if (method === 'tools/list') {
      result = { tools };
    } else {
      calls.push(params);
      const data = params.name === 'semantic_search_docs'
        ? { status: 'ready', items: semanticHit ? [{ path, version: 2, excerpt }] : [] }
        : experimental ? {
          output: 'Evidence: ranked matched\n' + JSON.stringify({ path, line: 3, score: 1, text: excerpt }),
          complete: true, confidence: 'strong', sources: [{ path: '/' + path, scopedPath: path, version: 2 }],
        } : { output: excerpt };
      result = { content: [], structuredContent: { ok: true, data } };
    }
    return Response.json({ jsonrpc: '2.0', id, result });
  });
  const answer = await projectTools('context', ['--root', root, '--client', 'codex', ...(flags ?? (experimental ? ['--compact', '--brief'] : [])), '--', query], storageDir, true);
  assert.deepEqual(unexpectedUrls, []);
  assert.deepEqual(methods, ['initialize', 'tools/list', ...calls.map(() => 'tools/call')]);
  for (const { arguments: args } of calls) {
    assert.equal(args.project_id, projectId);
    assert.match(args.taskId, UUID);
    assert.match(args.readId, UUID);
  }
  return { answer, calls };
}

test('a direct question uses only semantic evidence when ready', async t => {
  const { answer, calls } = await lookup(t);
  assert.deepEqual(calls.map(c => c.name), ['semantic_search_docs']);
  assert.equal(answer.search, 'standard semantic_search_docs (experimental disabled)');
  assert.equal(calls[0].arguments.query, question);
  assert.equal(answer.result.data.items[0].excerpt, excerpt);
});

test('strong focused evidence answers a direct question in one read', async t => {
  const { answer, calls } = await lookup(t, { experimental: true });
  assert.deepEqual(calls.map(c => c.name), ['explore_docs']);
  assert.equal(calls[0].arguments.command, 'evidence --ranked --focus ' + JSON.stringify(question) + ' /docs');
  assert.equal(answer.rendered, calls[0].arguments.taskId + ' keyword strong [ranked focus]\n"docs/retention.md"@2:3 "Keep records for 28 days."');
});

test('an empty semantic result falls back once under the same task with a new read ID', async t => {
  const { answer, calls } = await lookup(t, { semanticHit: false });
  assert.deepEqual(calls.map(c => c.name), ['semantic_search_docs', 'explore_docs']);
  assert.equal(answer.search, 'standard explore_docs evidence (experimental disabled, semantic empty)');
  const [first, second] = calls.map(c => c.arguments);
  assert.equal(second.command, 'evidence ' + JSON.stringify(question) + ' /docs');
  assert.equal(second.taskId, first.taskId);
  assert.notEqual(second.readId, first.readId);
  assert.equal(answer.result.data.output, excerpt);
});

for (const [reason, options] of [
  ['--standard', { flags: ['--standard', '--brief'] }],
  ['server lacks evidence --ranked', { ranked: false }],
  ['question >512 chars', { query: '😀'.repeat(513) }],
]) test('context explains standard fallback for ' + reason, async t => {
  const { answer, calls } = await lookup(t, { experimental: true, ...options });
  assert.equal(answer.search, 'standard semantic_search_docs (' + reason + ')');
  assert.deepEqual(calls.map(c => c.name), ['semantic_search_docs']);
});

test('focused JSON labels the command even without brief rendering', async t => {
  const { answer, calls } = await lookup(t, { experimental: true, flags: [], query: '😀'.repeat(512) });
  assert.equal(answer.search, 'ranked focus');
  assert.match(calls[0].arguments.command, /^evidence --ranked --focus /);
});
