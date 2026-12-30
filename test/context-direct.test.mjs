import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SourceVersions } from '../src/focused-read.mjs';
import { projectTools } from '../src/project-tools.mjs';
import { install, UUID } from '../src/setup.mjs';

const question = 'What is the retention period?';
const excerpt = 'Keep records for 28 days.';
const path = 'docs/retention.md';
const endpoint = 'https://example.test/mcp';

async function lookup(t, { experimental, semanticHit = true, ranked = true, expand = false, flags, query = question } = {}) {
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
  if (experimental !== undefined) await writeFile(join(root, 'foundocs.json'), JSON.stringify({ project_id: projectId, experimental }));

  // Advertise both indexes so a needless discovery call cannot hide behind a missing capability.
  const tools = ['get_rules_index', 'get_project_context', 'semantic_search_docs', 'explore_docs'].map(name => ({
    name, inputSchema: { type: 'object' },
    ...(name === 'explore_docs' && ranked && { description: 'evidence --ranked --focus' + (expand ? ' --expand' : '') }),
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
      const expanded = params.arguments.command?.startsWith('evidence --ranked --focus --expand ');
      const data = params.name === 'semantic_search_docs'
        ? { status: 'ready', items: semanticHit ? [{ path, version: 2, excerpt }] : [] }
        : params.arguments.command?.startsWith('evidence --ranked ') ? {
          output: 'Evidence: ranked matched\n' + JSON.stringify({ path, line: 3, score: 1, text: excerpt, ...(expanded && { expanded: true, startLine: 3, endLine: 3 }) }),
          complete: true, confidence: 'strong', sources: [{ path: '/' + path, scopedPath: path, version: 2, versionToken: '"guide:2"' }],
        } : { output: excerpt };
      result = { content: [], structuredContent: { ok: true, data } };
    }
    return Response.json({ jsonrpc: '2.0', id, result });
  });
  const answer = await projectTools('context', ['--root', root, '--client', 'codex', ...(flags ?? (experimental ? ['--compact', '--brief'] : [])), '--', ...[query].flat()], storageDir, true);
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
  const { answer, calls } = await lookup(t, { ranked: false });
  assert.deepEqual(calls.map(c => c.name), ['semantic_search_docs']);
  assert.equal(answer.search, 'standard semantic_search_docs (server lacks evidence --ranked)');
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
  const { answer, calls } = await lookup(t, { semanticHit: false, ranked: false });
  assert.deepEqual(calls.map(c => c.name), ['semantic_search_docs', 'explore_docs']);
  assert.equal(answer.search, 'standard explore_docs evidence (server lacks evidence --ranked, semantic empty)');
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

test('signed explorer continuation delegates logical read tracking to the server', async t => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'foundocs-continued-')));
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
  await writeFile(join(root, 'foundocs.json'), JSON.stringify({ project_id: projectId, experimental: true }));
  const cursor = 'r1.opaque.server', versionToken = '"A:3"', calls = [];
  const receipts = new SourceVersions();
  const book = receipts.bind(undefined, projectId);
  book.remember('docs/a.md', 3, versionToken);
  book.save('123456abcdef', { question: 'read docs/a.md@3:1', expected: versionToken, cursor, skip: 0 });
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(String(url), endpoint);
    if (init.method !== 'POST') return new Response(null, { status: 405 });
    const { id, method, params } = JSON.parse(init.body);
    if (method.startsWith('notifications/')) return new Response(null, { status: 202 });
    let result;
    if (method === 'initialize') {
      result = { protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'paging', version: '1' } };
    } else if (method === 'tools/list') {
      result = { tools: [{ name: 'explore_docs', inputSchema: { type: 'object' }, description: 'evidence --ranked --focus' }] };
    } else {
      calls.push(params.arguments);
      const data = { output: 'tail', complete: true, sources: [{ path: '/docs/a.md', version: 3, versionToken }] };
      result = { content: [], structuredContent: { ok: true, data } };
    }
    return Response.json({ jsonrpc: '2.0', id, result });
  });
  const { rendered } = await projectTools('context', [
    '--root',root,'--client','codex','--brief','--batch','--focused','--compact','--',
    'more 123456abcdef','read docs/a.md@3:1',
  ],storageDir,true,receipts);
  assert.equal(calls.length,2);
  const [cont, fresh] = calls;
  assert.equal(cont.cursor, cursor);
  for (const key of ['readId','taskId','purpose']) assert.equal(Object.hasOwn(cont,key),false);
  for (const args of calls) {
    assert.equal(args.scope,'project');
    assert.equal(args.project_id,projectId);
    assert.equal(args.versionToken,versionToken);
  }
  assert.match(fresh.readId,UUID);
  assert.match(fresh.taskId,UUID);
  assert.ok(fresh.purpose);
  assert.match(rendered,/tail/);
  assert.doesNotMatch(rendered,/opaque/);
});

for (const experimental of [undefined, false, 'true', 1, { experimental: true }]) {
  test('ranked briefs are available when experimental is ' + JSON.stringify(experimental), async t => {
    const { answer, calls } = await lookup(t, { experimental, expand: true, flags: ['--compact', '--brief'] });
    assert.deepEqual(calls.map(c => c.name), ['explore_docs']);
    assert.equal(calls[0]._meta['io.foundocs/search'], 'ranked-v1');
    assert.equal(calls[0].arguments.experimental, true);
    assert.match(calls[0].arguments.command, /^evidence --ranked --focus --expand /);
    assert.ok(answer.rendered.includes(excerpt));
  });
}

test('standard bypasses expanded brief even with the opt-in and server support', async t => {
  const { answer, calls } = await lookup(t, { experimental: true, expand: true, flags: ['--standard', '--compact', '--brief'] });
  assert.equal(answer.search, 'standard semantic_search_docs (--standard)');
  assert.equal(calls[0]._meta['io.foundocs/search'], 'standard-v1');
  assert.deepEqual(calls.map(c => c.name), ['semantic_search_docs']);
});

test('a JSON lookup retains the focused wire format when expansion is available', async t => {
  const { answer, calls } = await lookup(t, { expand: true, flags: [] });
  assert.equal(calls[0].arguments.command, 'evidence --ranked --focus ' + JSON.stringify(question) + ' /docs');
  assert.equal(answer.search, 'ranked focus');
  assert.equal(answer.result.data.expanded, undefined);
});

for (const flags of [['--brief'], ['--compact','--brief'], ['--brief','--batch'], ['--brief','--batch','--compact'], ['--brief','--batch','--focused']]) {
  test('negotiate expanded evidence for ' + flags.join(' '), async t => {
    const questions = flags.includes('--batch') ? [question, question] : [question];
    const { answer, calls } = await lookup(t, { expand: true, flags, query: questions });
    assert.equal(calls.length, questions.length);
    assert.equal(new Set(calls.map(c => c.arguments.taskId)).size, questions.length);
    assert.equal(new Set(calls.map(c => c.arguments.readId)).size, questions.length);
    for (const { name, arguments: args } of calls) {
      assert.equal(name, 'explore_docs');
      assert.equal(args.experimental, true);
      assert.equal(args.command, 'evidence --ranked --focus --expand ' + JSON.stringify(question) + ' /docs');
      assert.ok(answer.rendered.includes(args.taskId));
    }
    assert.equal(answer.rendered.split(excerpt).length, 2);
    if (questions.length === 2) assert.match(answer.rendered, /same passage as result 1/);
  });
}

test('an older focused server keeps independent rendering for every result', async t => {
  const { answer, calls } = await lookup(t, { experimental: true, flags: ['--brief','--batch','--focused','--compact'], query: [question, question] });
  assert.equal(calls.length, 2);
  for (const [i, { arguments: args }] of calls.entries()) {
    assert.equal(args.command, 'evidence --ranked --focus ' + JSON.stringify(question) + ' /docs');
    assert.ok(answer.rendered.includes((i + 1) + ' ' + args.taskId + ' keyword strong [ranked focus]'));
  }
  assert.equal(answer.rendered.split(excerpt).length, 3);
});

test('read, more and find remain ordinary queries without an explicit focused MCP session', async t => {
  const query = ['read docs/retention.md@2:3', 'more 123456abcdef', 'find docs/retention.md records'];
  const { calls } = await lookup(t, { experimental: true, expand: true, flags: ['--brief','--batch','--focused'], query });
  assert.deepEqual(calls.map(c => c.arguments.command), query.map(q => 'evidence --ranked --focus --expand ' + JSON.stringify(q) + ' /docs'));
});
