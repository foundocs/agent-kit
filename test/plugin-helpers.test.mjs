import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, writeFile, rm, symlink, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { local } from '../plugins/foundocs/skills/foundocs/scripts/local.mjs';

const endpoint = 'https://api.foundocs.com/api/plugin-upload';
const token = 'b'.repeat(43);
const url = endpoint + '#' + token;
const scripts = new URL('../plugins/foundocs/skills/foundocs/scripts/', import.meta.url);

async function fixture(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'plugin-local-')));
  t.after(() => rm(home, { force: true, recursive: true }));
  const projectId = randomUUID();
  const root = join(home, 'project');
  await mkdir(root);
  const config = join(root, 'foundocs.json');
  await writeFile(config, JSON.stringify({ project_id: projectId }));
  return { config, root, home, projectId };
}

test('shipped helper matches the installer readers and validators', () => {
  execFileSync(process.execPath, ['build-plugin-helpers.mjs', '--check'], { cwd: new URL('..', import.meta.url) });
});

test('ticket upload sends only the chosen file to the fixed endpoint without redirects or credential echo', async t => {
  const { root, projectId } = await fixture(t);
  const input = { projectId, filePath: 'card.png', kind: 'image', url };
  const file = Buffer.from('iVBORw0KGgo=', 'base64');
  await writeFile(join(root, input.filePath), file);
  const image = 'https://foundocs.velodyusercontents.com/images/' + 'a'.repeat(64) + '.png';
  const receipt = { url: image, markdown: '![card](' + image + ')' };
  const result = await local('upload', root, input, async (target, opts) => {
    assert.equal(target, endpoint);
    assert.equal(opts.method, 'POST');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.Authorization, 'Bearer ' + token);
    assert.equal(opts.headers['Content-Type'], 'image/png');
    assert.equal(opts.headers['X-Foundocs-Project-Id'], projectId);
    assert.equal(opts.headers['X-Foundocs-Upload-Kind'], 'image');
    assert.deepEqual(opts.body, file);
    return Response.json({ ok: true, data: { ...receipt, ignored: token } });
  });
  assert.deepEqual(result, receipt);
  const sceneUrl = '/api/projects/' + projectId + '/scenes/' + 'c'.repeat(64) + '.excalidraw';
  await writeFile(join(root, 'map.excalidraw'), '{"type":"excalidraw"}');
  const scene = await local('upload', root, { ...input, kind: 'excalidraw', filePath: 'map.excalidraw' }, async (_, opts) => {
    assert.equal(opts.headers['Content-Type'], 'application/json');
    assert.equal(opts.headers['X-Foundocs-Project-Id'], projectId);
    assert.equal(opts.headers['X-Foundocs-Upload-Kind'], 'excalidraw');
    assert.equal(opts.body.toString(), '{"type":"excalidraw"}');
    return Response.json({ ok: true, data: { url: sceneUrl, markdown: '![](' + sceneUrl + ')' } });
  });
  assert.equal(scene.url, sceneUrl);
});

test('mismatched binding, malicious URL, symlinks, hidden and oversized files never leave the project', async t => {
  const { root, projectId, home } = await fixture(t);
  const attempts = [];
  await writeFile(join(root, 'card.png'), 'image');
  await writeFile(join(root, '.key.png'), 'private');
  await writeFile(join(root, 'big.png'), Buffer.alloc(4 * 1024 * 1024 + 1));
  await writeFile(join(home, 'other.png'), 'other');
  await symlink(join(home, 'other.png'), join(root, 'link.png'));
  for (const patch of [{ projectId: randomUUID() }, { url: 'https://example.org#' + token }, { url: endpoint + '?url=x#' + token },
    { filePath: '.key.png' }, { filePath: 'link.png' }, { filePath: '../other.png' }, { filePath: 'big.png' }]) {
    await assert.rejects(local('upload', root, { projectId, url, filePath: 'card.png', kind: 'image', ...patch }, async (...args) => attempts.push(args)));
  }
  assert.deepEqual(attempts, []);
});

test('initial import releases only the selected, unchanged body and reuses its write ID', async t => {
  const { root, projectId } = await fixture(t);
  const draft = { projectId, created: '2026-09-10', items: ['api', 'intro'].map(name => ({
    source: name + '.md', path: 'docs/' + name + '.md', title: name, tldr: 'Guide', bodyMarkdown: 'Text for ' + name,
  })) };
  const rows = await local('initial-import review', root, draft);
  assert.deepEqual(rows.map(row => row.path), ['docs/api.md', 'docs/intro.md']);
  assert.ok(!JSON.stringify(rows).includes('Text for'));
  draft.approvedRequestId = rows[1].requestId;
  const selected = await local('initial-import prepare', root, draft);
  assert.deepEqual(selected, { tool: 'create_doc', args: { requestId: rows[1].requestId, project_id: projectId, created: draft.created,
    path: 'docs/intro.md', title: 'intro', tags: [], tldr: 'Guide', bodyMarkdown: 'Text for intro', reason: 'Foundocs initial import' } });
  assert.deepEqual(await local('initial-import prepare', root, draft), selected);
  draft.items[1].bodyMarkdown = 'Replacement text';
  await assert.rejects(local('initial-import prepare', root, draft), /Changed/);
});

test('episode honors explicit opt-out and refuses captures for another project', async t => {
  const { root, projectId, config } = await fixture(t);
  const capture = { requestId: randomUUID(), event: { sourceEventId: 'event', occurredAt: '2026-01-01T00:00:00Z' } };
  assert.deepEqual(await local('episode', root, { projectId, capture }), { tool: 'capture_episode', args: { project_id: projectId, ...capture } });
  await assert.rejects(local('episode', root, { projectId, capture: { ...capture, project_id: randomUUID() } }));
  await writeFile(config, JSON.stringify({ project_id: projectId, episodes: { enabled: false } }));
  assert.deepEqual(await local('episode', root, { projectId, capture }), { status: 'disabled' });
});

test('standalone Dreaming requests consent and scopes and redacts history without npm or real user data', async t => {
  const { root, projectId, home } = await fixture(t);
  await cp(scripts, join(home, 'scripts'), { recursive: true });
  const codex = join(home, '.codex');
  await mkdir(join(codex, 'sessions'), { recursive: true });
  const run = (action, extra) => spawnSync(process.execPath, [join(home, 'scripts', 'local.mjs'), 'dream-sessions', action, '--root', root], {
    cwd: home, input: JSON.stringify({ projectId, ...extra }), encoding: 'utf8',
    env: { HOME: home, CODEX_HOME: codex, CLAUDE_CONFIG_DIR: join(home, '.claude') },
  });
  const denied = run('scan', { host: 'codex' });
  assert.equal(denied.status, 1);
  assert.equal(denied.stdout, '');
  for (const cwd of [root, home]) {
    const id = randomUUID();
    await writeFile(join(codex, 'sessions', 'rollout-fixture-' + id + '.jsonl'), [
      { type: 'session_meta', payload: { id, cwd } },
      { type: 'response_item', timestamp: new Date().toISOString(), payload: { type: 'message', role: 'user', content: [
        { type: 'input_text', text: cwd === root ? 'Plan approved. fdo_at_secret12345 ' + url : 'Unrelated message' }] } },
    ].map(row => JSON.stringify(row)).join('\n') + '\n');
  }
  const scan = JSON.parse(run('scan', { host: 'codex', conversationConsent: true }).stdout);
  const ids = { scanId: scan.scanId, batchId: scan.nextBatchId };
  const { messages } = JSON.parse(run('batch', ids).stdout);
  assert.equal(messages.length, 1);
  assert.match(messages[0].text, /Plan approved/);
  assert.doesNotMatch(messages[0].text, /secret12345|b{43}/);
  const findings = [{ state: 'agreed', summary: 'Plan approved.', evidence: [{ id: messages[0].id, quote: 'Plan approved.' }] }];
  const { groups } = JSON.parse(run('submit', { ...ids, findings }).stdout);
  assert.equal(groups[0].findings[0].summary, 'Plan approved.');
  assert.deepEqual(JSON.parse(run('ack', { scanId: scan.scanId, groups: [groups[0].id] }).stdout), { acknowledged: 1, pendingGroups: 0 });
});

test('nested projects use only their own binding, including after deletion or a switch', async t => {
  const { root, projectId, config } = await fixture(t);
  const other = join(root, 'subproject');
  const nested = join(other, 'foundocs.json');
  const otherId = randomUUID();
  const draft = (folder, target) => local('initial-import review', folder, { projectId: target, created: '2026-09-10',
    items: [{ source: 'intro.md', path: 'docs/intro.md', title: target, tldr: 'Guide', bodyMarkdown: 'Intro' }] });
  await mkdir(other);
  await assert.rejects(draft(other, projectId), { code: 'ENOENT' });
  await writeFile(nested, JSON.stringify({ project_id: otherId }));
  assert.equal((await draft(other, otherId))[0].title, otherId);
  await assert.rejects(draft(other, projectId), /Binding changed/);
  assert.equal((await draft(root, projectId))[0].title, projectId);
  await writeFile(nested, '{');
  await assert.rejects(draft(other, projectId), SyntaxError);
  await rm(nested);
  await assert.rejects(draft(other, otherId), { code: 'ENOENT' });
  await symlink(config, nested);
  await assert.rejects(draft(other, projectId));
  await rm(nested);
  await writeFile(nested, JSON.stringify({ project_id: projectId }));
  await assert.rejects(draft(other, otherId), /Binding changed/);
  assert.equal((await draft(other, projectId))[0].title, projectId);
});
