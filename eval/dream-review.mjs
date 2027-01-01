// Run from the product root using its tsx. All documents and accounts are synthetic.
// Compare response payloads on exactly the same run and pinned document versions.
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
import { encode } from 'gpt-tokenizer/encoding/o200k_base';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const product = process.cwd();
const setup = fileURLToPath(new URL('../', import.meta.url));
const { httpFixture } = await import(pathToFileURL(resolve(product, 'apps/server/src/mcp/http-fixture.ts')).href);
const fixture = await httpFixture();
const cost = data => encode(JSON.stringify(data)).length;
const guide = 'skills/foundocs/references/dreaming.md';
const read = file => readFileSync(resolve(setup, file), 'utf8');
const old = execFileSync('git', ['show', 'b106465:' + guide], { cwd: setup, encoding: 'utf8' });
const entry = read(guide);
const extensions = [...entry.matchAll(/\]\((dream-[a-z]+\.md)\)/g)].map(m => read('skills/foundocs/references/' + m[1]));
try {
  const owner = await fixture.account();
  const client = await owner.connect();
  const call = async (name, args) => {
    const reply = await client.callTool({ name, arguments: { project_id: owner.projectId, ...args } });
    const value = reply.structuredContent;
    assert.equal(value?.ok, true, name + ' ' + JSON.stringify(value?.error));
    return value.data;
  };
  const prefix = Array.from({ length: 58 }, (_, i) => 'Section ' + i + ': install the service, save a local backup and check the audit log.').join('\n');
  const oldValue = 'Production retention: 30 days.';
  const newValue = 'Production retention: 90 days.';
  const exception = 'Development retention: 7 days.';
  const selected = [oldValue, newValue, exception];
  const bodies = [
    [oldValue, exception, '[Policy](policy.md)'],
    [newValue, 'Approved by Operations for December.'],
    [oldValue, '[Runbook](runbook.md)'],
    [newValue, 'Production retention in the release notice.'],
    ['Development instructions only.'],
    ['Historical staging example.'],
    ['Billing backup procedure.'],
    ['Incident response.'],
  ];
  const names = ['runbook', 'policy', 'copy', 'notice', 'local', 'staging', 'billing', 'incident'];
  const docs = [];
  for (const [i, lines] of bodies.entries()) {
    const input = { kind: 'document', category: null, path: 'docs/' + names[i] + '.md', title: names[i],
      tldr: 'Service notes', created: '2026-12-01', tags: [], reason: 'Fixture', bodyMarkdown: [prefix, ...lines].join('\n') };
    const saved = await call('create_doc', { ...input, requestId: randomUUID() });
    docs.push({ input, id: saved.id, versionToken: saved.versionToken });
  }
  const { run } = await call('dream_memory', { action: 'begin', requestId: randomUUID(), agentName: 'Comparison', promptVersion: 'dreaming-v2', conversationReview: 'skipped' });
  const frozen = { runId: run.id, leaseGeneration: run.leaseGeneration };
  const readDoc = async doc => {
    const data = await call('get_doc', { id: doc.id });
    assert.equal(data.versionToken, doc.versionToken);
    assert.equal(data.bodyMarkdown.length, doc.input.bodyMarkdown.length);
    return data;
  };
  const all = [];
  for (const doc of docs) all.push(await readDoc(doc));
  const focused = await call('get_dream', { runId: run.id, focus: { contentId: docs[0].id, leaseGeneration: run.leaseGeneration, terms: ['Production', 'retention'] } });
  const byId = new Map(focused.items.map(item => [item.contentId, item]));
  assert.equal(byId.get(docs[1].id)?.via.direction, 'out');
  assert.equal(byId.get(docs[2].id)?.via.direction, 'in');
  assert.equal(byId.get(docs[3].id)?.via, 'terms');
  assert.ok(focused.items.every(item => item.truncated && !item.evidenceOnly));
  assert.ok(selected.every(value => focused.items.some(item => item.excerpt.includes(value))));
  // Charge the new route for rereading BOTH full update targets and the governing source.
  const inspected = [];
  for (const doc of docs.slice(0, 3)) inspected.push(await readDoc(doc));
  const before = all.reduce((n, item) => n + cost(item), 0);
  const after = cost(focused) + inspected.reduce((n, item) => n + cost(item), 0);
  assert.ok(after < before);
  const ref = doc => ({ contentId: doc.id, versionToken: doc.versionToken });
  const targets = [docs[0], docs[2]];
  const candidate = { candidateId: randomUUID(), stages: [4], requestedDisposition: 'review_candidate', title: 'Align production retention',
    reason: 'Approved December operations policy supersedes the old runbook.', impact: 'Development remains at seven days.',
    resolution: { canonicalId: docs[1].id, scope: 'Production', effective: 'December', authority: 'Operations', exceptions: exception },
    targets: targets.map(ref), evidence: docs.slice(0, 3).map((doc, i) => ({ ...ref(doc), excerpt: i === 1 ? newValue : oldValue, location: names[i] })),
    mutations: targets.map((doc, i) => ({ type: 'update', contentId: doc.id, after: { ...doc.input,
      bodyMarkdown: doc.input.bodyMarkdown.replace(oldValue, i ? 'See [policy](policy.md) for production retention.' : newValue) } })),
    dependsOn: [], alternatives: [], uncertainty: [] };
  const request = { ...frozen, action: 'submit', requestId: randomUUID(), candidates: [candidate] };
  const full = await call('dream_memory', request);
  const receipt = await call('dream_memory', { ...request, compact: true });
  assert.equal(receipt.changes[0].id, full.changes[0].id);
  assert.equal(receipt.changes[0].status, 'proposed');
  const verification = await call('get_dream', { runId: run.id, compact: true });
  assert.equal(verification.run.pendingReviewCount, 1);
  assert.equal(verification.run.targetTotal, docs.length);
  assert.equal(verification.changes.length, 0);
  const change = full.changes[0];
  const url = '/api/projects/' + owner.projectId + '/dreaming';
  const history = async () => (await (await owner.ownerFetch(url)).json()).items[0];
  assert.equal((await history()).highlights[0].status, 'proposed');
  const decide = async action => {
    const response = await owner.ownerFetch(url + '/' + run.id + '/changes/' + change.id + '/decision',
      { action, revision: change.revision, hash: change.hash, requestId: randomUUID() });
    assert.equal(response.status, 200);
  };
  await decide('approve');
  const applied = (await history()).highlights[0];
  assert.equal(applied.status, 'applied');
  assert.ok(applied.before.includes(oldValue) && applied.after.includes(newValue));
  const body = async i => (await call('get_doc', { id: docs[i].id })).bodyMarkdown;
  assert.ok((await body(0)).includes(exception));
  assert.ok((await body(0)).includes(newValue));
  assert.ok((await body(2)).includes('[policy](policy.md)'));
  for (const i of [0, 2]) assert.ok(!(await body(i)).includes(oldValue));
  assert.equal(await body(1), docs[1].input.bodyMarkdown);
  await decide('revert');
  assert.equal((await history()).highlights[0].status, 'reverted');
  for (const i of [0, 2]) assert.equal(await body(i), docs[i].input.bodyMarkdown);
  console.log(JSON.stringify({
    tokenizer: 'o200k_base', billing: 'not measured', task: 'locate and verify production retention conflicts, not whole-project coverage',
    documents: docs.length, located: focused.items.length, fullReads: inspected.length, signals: selected.length,
    retrieval: { allDocuments: before, focusAndThreeReads: after },
    submit: { full: cost(full), compact: cost(receipt), verification: cost(verification) },
    instructions: { prior: encode(old).length, entry: encode(entry).length, withAllExtensions: encode(entry).length + extensions.reduce((n,s) => n + encode(s).length, 0) },
    conflicts: { applied: targets.length, unchangedException: true, restored: targets.length, duplicateWrites: 0 }
  }, null, 2));
} finally { await fixture.close(); }
