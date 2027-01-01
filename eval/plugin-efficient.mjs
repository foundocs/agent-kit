// "$PRODUCT_ROOT/apps/server/node_modules/.bin/tsx" eval/plugin-efficient.mjs "$PRODUCT_ROOT"
// Real OAuth and npm bridge MCP calls, in-memory authentication and content. No model or external services.
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { encode } from 'gpt-tokenizer/encoding/o200k_base';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openToolSession } from '../src/bridge.mjs';

if (!process.argv[2]) throw new Error('Pass the product checkout as the first argument.');
const product = pathToFileURL(resolve(process.argv[2]) + '/');
const { mcpRoutes, readMcpConfig } = await import(new URL('apps/server/src/mcp/routes.ts', product));
const policies = await import(new URL('packages/content-contracts/src/recording-policy.ts', product));
const settings = { source: 'workspace', effective: {
  recordingLevel: 'full', items: policies.resolveRecordingItems('full'), readEvaluation: 'helpful_only',
  conversationReviewMode: 'inherit', consolidationIntensity: 'conservative',
} };
const rules = {
  recordingPolicy: policies.buildRecordingPolicy(settings), dreamingPolicy: policies.buildDreamingPolicy(settings),
  readEvaluationPolicy: policies.buildReadEvaluationPolicy(settings),
  directories: [{ directory: '.', description: null }, { directory: 'ui', description: 'Interface guidelines' }],
  rootRules: Array.from({ length: 12 }, (_, i) => ({
    file: `workflow-${i}.md`, title: `Guideline ${i}`, tldr: 'Check the project workflow before making changes.',
  })),
  nextCursor: null, rootNextCursor: null,
};

const projectId = 'd640cfc0-ad32-4845-923d-e6d8744c4343';
const workspaceId = '0afdd163-2926-4f3a-b647-357f52dbd7cc';
const sessionId = '382cdd09-686f-446e-aafc-85b091db395d';
const when = '2026-07-17T00:00:00.000Z';
const documents = [
  ['api', '⚠ Recheck the client compatibility matrix before enabling the new endpoint.'],
  ['desktop', 'Ready after the final check of the signed desktop packages.'],
  ['search', '⚠ Keep the existing search index until the migration has completed.'],
  ['web', 'Ready for deployment with the updated localization files.'],
].map(([name, status], i) => {
  const id = `4f08076f-cd07-4060-a16f-8bdb4de47a0${i}`, path = `docs/rollout/${name}.md`;
  return {
    id, projectId, workspaceId, scope: 'project', projectSlug: 'sample',
    documentUrl: `https://example.org/sample/${id}`, path, scopedPath: path, title: `Rollout for ${name}`,
    kind: 'document', category: null, tldr: 'Deployment checks and rollback instructions.', tags: ['release'],
    created: when.slice(0, 10), createdAt: when, updatedAt: when, deletedAt: null, version: 2, versionToken: `"${id}:2"`,
    bodyMarkdown: `${status}\n\n## Checklist\nVerify the latest staging build for ${name}. Check the deployment log and confirm that all smoke tests pass before enabling traffic.`,
  };
});
const app = mcpRoutes({
  authenticateKey: async token => {
    assert.equal(token, 'sd_fixture');
    return { type: 'key', keyId: 'npm-fixture' };
  },
  authenticateMcpToken: async () => ({ principal: { type: 'key', keyId: 'fixture' }, clientId: 'plugin', scopes: ['mcp:read'] }),
  consumeMcpRateLimit: async () => ({ allowed: true, retryAfterSeconds: 60 }),
  recordKeyUse() {}, recordContextSearch() {},
  checkProjectAccess(id) { assert.equal(id, projectId); },
  rulesIndex: () => rules,
  previewSearch(id, _, input) {
    assert.equal(id, projectId);
    assert.equal(input.scope, 'project');
    return { view: 'preview', nextCursor: null, items: documents.filter(d => d.path.includes(input.query))
      .map(({ id, projectId, version, path, scopedPath, title, tldr }) => ({ id, projectId, version, path, scopedPath, title, tldr })) };
  },
  getSearchDocument(id, _, input) {
    assert.equal(id, projectId);
    assert.equal(input.scope, 'project');
    const item = documents.find(d => d.path === input.path);
    return { item, etag: item.versionToken };
  },
  summarize: ({ bodyMarkdown, ...summary }) => summary,
  recordRetrievals(id, _, input, _binding, name, delivered) {
    assert.equal(id, projectId);
    assert.equal(input.taskId, 'rollout');
    return { readId: input.readId, retrievals: delivered.map(({ snapshot: doc }, i) => ({
      contentId: doc.id, version: doc.version, projectId, retrievalId: `970ebefc-ec02-4223-82a1-9ef8af004${name === 'get_doc' ? '10' : '20'}${i}`,
    })) };
  },
}, readMcpConfig({}));
const client = new Client({ name: 'plugin-efficiency', version: '1' });
const mcpUrl = 'http://127.0.0.1:6400/';
const localFetch = (input, init) => app.request(new Request(input, init));
const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
  requestInit: { headers: { Authorization: 'Bearer fdo_at_fixture' } },
  fetch: localFetch,
});

const tokens = value => encode(JSON.stringify(value)).length;
async function measure(run, session = client) {
  const cost = { calls: 0, request: 0, result: 0 };
  await run(async (name, args) => {
    const request = { name, arguments: { project_id: projectId, ...args } };
    const response = await session.callTool(request);
    const result = response.structuredContent;
    assert.equal(result?.ok, true, JSON.stringify(result ?? response.content));
    assert.deepEqual(JSON.parse(response.content[0].text), result);
    cost.calls++;
    cost.request += tokens(request);
    cost.result += tokens(result);
    return result.data;
  });
  return { ...cost, total: cost.request + cost.result };
}

async function npmCode(code, oauthData) {
  const originalFetch = globalThis.fetch;
  const root = await mkdtemp(join(tmpdir(), 'foundocs-efficient-'));
  const credentialPath = join(root, 'fixture.json');
  let session;
  try {
    await writeFile(credentialPath, JSON.stringify({ projectId, workspaceId, value: 'sd_fixture' }), { mode: 0o600 });
    globalThis.fetch = localFetch;
    session = await openToolSession({ projectId, workspaceId, mcpUrl, credentialPath, root, client: 'codex', managedStdio: true, updateStorage: root });
    const { tools } = await session.listTools();
    assert.ok(tools.some(t => t.name === 'execute_read' && t.annotations?.readOnlyHint), 'Expected read-only execute_read via the npm bridge');
    assert.ok(!tools.some(t => t.name === 'read_compact'), 'read_compact is OAuth only');
    return await measure(async call => {
      assert.deepEqual(await call('execute_read', { code }), oauthData);
    }, session);
  } finally {
    await session?.close();
    globalThis.fetch = originalFetch;
    await rm(root, { recursive: true, force: true });
  }
}

async function ruleReads(count) {
  const comparison = {};
  for (const mode of ['direct', 'compact', 'stamp']) {
    comparison[mode] = await measure(async call => {
      let knownStamp;
      for (let i = 0; i < count; i++) {
        const args = { scope: 'references' };
        if (mode === 'direct') {
          assert.deepEqual(await call('get_rules_index', args), rules);
          continue;
        }
        const options = mode === 'stamp' ? { sessionId, knownStamp } : {};
        const data = await call('read_compact', { tool: 'get_rules_index', args, ...options });
        if (knownStamp) {
          assert.deepEqual(data, { unchanged: true });
          continue;
        }
        const { stamp, directories, rootRules, ...policies } = data;
        if (mode === 'stamp') assert.ok(stamp);
        else assert.equal(stamp, undefined);
        knownStamp = stamp;
        assert.deepEqual({ ...policies, nextCursor: null, rootNextCursor: null,
          directories: directories.map(([directory, description]) => ({ directory, description })),
          rootRules: rootRules.map(([file, title, tldr]) => ({ file, title, tldr })),
        }, rules);
      }
    });
  }
  return comparison;
}

// A small, complete result can cost more through either wrapper.
async function emptyPreview() {
  const args = { query: 'missing', view: 'preview' };
  const input = { scope: 'project', ...args };
  const expected = { view: 'preview', items: [], nextCursor: null };
  return {
    direct: await measure(async call => assert.deepEqual(await call('search_docs', input), expected)),
    compact: await measure(async call => assert.deepEqual(await call('read_compact', { tool: 'search_docs', args: input }), expected)),
    code: await measure(async call => {
      const code = `return await fd.search_docs(${JSON.stringify(args)})`;
      assert.deepEqual(await call('execute_read', { code }), { value: expected });
    }),
  };
}

// One cited excerpt, or all warning excerpts from a search. Match the same
// project scope, read lengths and retrieval IDs, including discarded rows.
async function excerpts(batch) {
  const length = 100;
  const tracking = { taskId: 'rollout', readId: batch ? 'bb5cc7ac-b426-4a40-8747-d080da468d63' : '251a8342-d899-4b10-9b38-ae645ccdf5c1' };
  const target = { path: documents[0].path, length, ...tracking };
  const search = { query: 'rollout', view: 'preview' };
  const cite = d => ({ path: d.path, documentUrl: d.documentUrl, version: d.version, excerpt: d.bodyMarkdown });
  const projection = 'd=>({path:d.path,documentUrl:d.documentUrl,version:d.version,excerpt:d.bodyMarkdown})';
  const code = batch
    ? `const r=await fd.search_docs(${JSON.stringify(search)});
const d=await fd.get_docs({items:r.items.map(x=>({path:x.path,length:${length}})),readId:'${tracking.readId}',taskId:'rollout'});
return d.items.filter(x=>x.ok&&x.data.bodyMarkdown[0]==='⚠').map(x=>x.data).map(${projection});`
    : `const d=await fd.get_doc(${JSON.stringify(target)});return [d].map(${projection});`;
  const comparison = {};
  let expected, oauthData;
  for (const mode of ['direct', 'compact', 'code']) {
    comparison[mode] = await measure(async call => {
      const read = (tool, input) => {
        const args = { scope: 'project', ...input };
        return mode === 'direct' ? call(tool, args) : call('read_compact', { tool, args });
      };
      let value, receipt, continuation;
      if (mode === 'code') {
        const data = await call('execute_read', { code });
        oauthData = data;
        value = data.value;
        receipt = data.reads.find(r => r.readId === tracking.readId);
        continuation = receipt.partial;
      } else if (batch) {
        const hits = await read('search_docs', search);
        receipt = await read('get_docs', { items: hits.items.map(x => ({ path: x.path, length })), ...tracking });
        value = receipt.items.filter(x => x.ok && x.data.bodyMarkdown.startsWith('⚠')).map(x => cite(x.data));
        continuation = receipt.items.map(({ index, data }) => ({ index, nextOffset: data.nextOffset, versionToken: data.versionToken }));
      } else {
        receipt = await read('get_doc', target);
        value = [cite(receipt)];
      }
      const { readId, retrievals } = receipt;
      assert.equal(readId, tracking.readId);
      const sources = batch ? documents : documents.slice(0, 1);
      assert.deepEqual(retrievals.map(r => r.contentId), sources.map(d => d.id));
      if (batch) {
        assert.deepEqual(continuation, documents.map((d, index) => ({ index, nextOffset: length, versionToken: d.versionToken })));
      } else {
        assert.equal(receipt.nextOffset, length);
        assert.equal(receipt.versionToken, documents[0].versionToken);
      }
      const selected = batch ? [documents[0], documents[2]] : [documents[0]];
      assert.deepEqual(value, selected.map(d => ({ ...cite(d), excerpt: d.bodyMarkdown.slice(0, length) })));
      expected ??= retrievals;
      assert.deepEqual(retrievals, expected);
    });
  }
  if (batch) comparison.npmCode = await npmCode(code, oauthData);
  return comparison;
}

const log = console.info;
try {
  console.info = () => {}; // Keep the benchmark JSON separate from the in-process OAuth transport logs.
  await client.connect(transport);
  console.log(JSON.stringify({
    encoding: 'o200k_base', counted: 'tool name + arguments and one structured result per call, excluding discovery and transport',
    rulesOnce: await ruleReads(1), rulesTen: await ruleReads(10),
    emptyPreview: await emptyPreview(), oneExcerpt: await excerpts(false), searchFourReadFourCiteTwo: await excerpts(true),
  }, null, 2));
} finally {
  console.info = log;
  await client.close();
}
