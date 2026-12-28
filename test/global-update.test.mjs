import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { bindProject, installGlobal } from '../src/global.mjs';
import { install } from '../src/setup.mjs';

const exec = promisify(execFile);
const cli = new URL('../src/cli.mjs', import.meta.url).pathname;
const version = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
const serverName = id => 'foundocs_' + createHash('sha256').update(id).digest('hex').slice(0, 12);

async function fixture(t) {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'foundocs-global-update-')));
  t.after(() => rm(base, { recursive: true, force: true }));
  const storage = join(base, 'private');
  const home = join(base, 'host');
  const bin = join(base, 'bin');
  await mkdir(home); await mkdir(bin);
  for (const client of ['codex', 'claude']) await symlink(process.execPath, join(bin, client));
  const env = { ...process.env, HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: home, GEMINI_CLI_HOME: home,
    FOUNDOCS_SETUP_HOME: storage, PATH: bin + ':' + process.env.PATH };
  const catalogs = new Map();
  const options = { storage, prepareHost: async () => async () => {}, fetch: async (url, init) => {
    const body = init.body && JSON.parse(init.body);
    if (new URL(url).pathname === '/api/setup/exchange') return Response.json({ workspaceId: body.workspaceId, projectId: null, value: 'private-' + body.workspaceId });
    return Response.json(catalogs.get(new URL(url).pathname.split('/')[4]));
  } };
  async function folder(name) {
    const root = join(base, name);
    await mkdir(root);
    await exec('git', ['init', '-q', root]);
    return root;
  }
  async function register(client, name = 'Workspace') {
    const workspace = { id: randomUUID(), name };
    catalogs.set(workspace.id, { workspace, projects: [] });
    await installGlobal({ version: 2, client, projectId: null, workspaceId: workspace.id, workspaceName: name, attemptId: randomUUID(),
      code: 'sd_setup_' + 'a'.repeat(43), exchangeUrl: 'https://foundocs.test/api/setup/exchange', mcpUrl: 'https://foundocs.test/mcp' }, options);
    return workspace;
  }
  async function bind(root, client, workspace) {
    const project = { id: randomUUID(), name: 'Bound' };
    catalogs.get(workspace.id).projects.push(project);
    const result = await bindProject('link', { root, client, storage, workspace: workspace.id, id: project.id }, options);
    assert.equal(result.status, 'linked');
    return project;
  }
  async function run(args, extraEnv = {}) {
    try {
      const { stdout } = await exec(process.execPath, [cli, ...args], { env: { ...env, ...extraEnv } });
      return { code: 0, json: JSON.parse(stdout) };
    } catch (error) {
      return { code: error.code, json: JSON.parse(error.stderr) };
    }
  }
  // Simulate an older global release by pinning the managed MCP entry back.
  async function pinCodex(workspace, pinned) {
    const path = join(home, '.codex', 'config.toml');
    await mkdir(join(home, '.codex'), { recursive: true });
    const args = ['--yes', 'foundocs@' + pinned, 'mcp-global', '--client', 'codex', '--workspace', workspace.id, '--storage', storage];
    await writeFile(path, '# keep me\n[mcp_servers.' + serverName(workspace.id) + ']\ncommand = "npx"\nargs = ' + JSON.stringify(args) + '\n');
    return path;
  }
  return { base, storage, home, env, folder, register, bind, run, pinCodex };
}

async function snapshot(path) {
  const out = {};
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const child = join(dir, entry.name);
      if (entry.isDirectory()) await walk(child);
      else out[child] = await readFile(child, 'utf8');
    }
  }
  await walk(path).catch(error => { if (error.code !== 'ENOENT') throw error; });
  return out;
}

test('global-only user: update --root on a global binding patches the global installation', async t => {
  const f = await fixture(t);
  const ws = await f.register('codex');
  const root = await f.folder('global-project');
  const project = await f.bind(root, 'codex', ws);
  const config = await f.pinCodex(ws, '0.7.0');
  const skill = join(root, '.agents/skills/foundocs/release.json');
  const bindingBefore = await readFile(join(root, 'foundocs.json'), 'utf8');

  const result = await f.run(['update', '--root', root]);
  assert.equal(result.code, 0, JSON.stringify(result.json));
  assert.equal(result.json.scope, 'global');
  assert.equal(result.json.version, version);
  assert.deepEqual(result.json.binding, { workspaceId: ws.id, projectId: project.id });
  assert.deepEqual(result.json.clients, [{ client: 'codex', workspaces: 1, skills: 'refreshed' }]);
  const host = await readFile(config, 'utf8');
  assert.ok(host.includes('"foundocs@' + version + '"'), host);
  assert.ok(host.startsWith('# keep me\n'));
  assert.equal(JSON.parse(await readFile(skill, 'utf8')).version, version);
  assert.ok((await readFile(join(f.home, '.codex/skills/foundocs-workspace/SKILL.md'), 'utf8')).includes('foundocs@' + version));
  assert.equal(await readFile(join(root, 'foundocs.json'), 'utf8'), bindingBefore);
  // No project-scoped installation record or project MCP config is created.
  await assert.rejects(readdir(join(f.storage, 'projects')), { code: 'ENOENT' });
  await assert.rejects(readFile(join(root, '.codex/config.toml')), { code: 'ENOENT' });

  const again = await f.run(['update-skills', '--root', root, '--client', 'codex', '--storage', f.storage]);
  assert.equal(again.code, 0, JSON.stringify(again.json));
  assert.equal(again.json.scope, 'global');
});

test('global-only user: neutral grok-bot binding refreshes private workspace skill and folder skills', async t => {
  const f = await fixture(t);
  const ws = await f.register('grok-bot');
  const root = await f.folder('bot-project');
  await f.bind(root, 'grok-bot', ws);
  const result = await f.run(['update', '--root', root]);
  assert.equal(result.code, 0, JSON.stringify(result.json));
  assert.deepEqual(result.json.clients, [{ client: 'grok-bot', workspaces: 1, skills: 'refreshed' }]);
  assert.equal(result.json.runtime.reconnectRequired, false);
  await readFile(join(f.storage, 'global/grok-bot/skills/foundocs-workspace/SKILL.md'));
  await assert.rejects(readdir(join(f.storage, 'projects')), { code: 'ENOENT' });
});

test('global installed, folder without any Foundocs setup: updates global and writes nothing into the folder', async t => {
  const f = await fixture(t);
  const ws = await f.register('codex');
  const config = await f.pinCodex(ws, '0.7.0');
  const root = await f.folder('plain');
  const before = await snapshot(root);
  const result = await f.run(['update', '--root', root]);
  assert.equal(result.code, 0, JSON.stringify(result.json));
  assert.equal(result.json.scope, 'global');
  assert.equal(result.json.binding, null);
  assert.deepEqual(result.json.clients, [{ client: 'codex', workspaces: 1 }]);
  assert.ok((await readFile(config, 'utf8')).includes('"foundocs@' + version + '"'));
  assert.deepEqual(await snapshot(root), before);
  await assert.rejects(readdir(join(f.storage, 'projects')), { code: 'ENOENT' });
});

test('global binding without a matching registration fails without creating local files', async t => {
  const f = await fixture(t);
  const root = await f.folder('orphan');
  await writeFile(join(root, 'foundocs.json'), JSON.stringify({ workspace_id: randomUUID(), project_id: randomUUID() }));
  const before = await snapshot(root);
  const result = await f.run(['update', '--root', root]);
  assert.equal(result.code, 1);
  assert.match(result.json.message, /No global workspace installation/);
  assert.deepEqual(await snapshot(root), before);
  await assert.rejects(readdir(f.storage), { code: 'ENOENT' });
});

test('local user: update --root keeps patching the project installation while a global installation exists', async t => {
  const f = await fixture(t);
  const ws = await f.register('codex');
  const globalConfig = await f.pinCodex(ws, '0.7.0');
  const globalBefore = await readFile(globalConfig, 'utf8');
  const root = await f.folder('local-project');
  const projectId = randomUUID(), workspaceId = randomUUID();
  await install(root, { version: 1, client: 'codex', projectId, workspaceId, attemptId: randomUUID(), code: 'one_time_private_code_32charslong',
    exchangeUrl: 'https://foundocs.test/api/setup/exchange', mcpUrl: 'https://foundocs.test/mcp' }, { storageDir: f.storage,
    probeClient: async () => ({ client: 'codex', version: 'fixture', helper: 'supported' }),
    fetch: async () => Response.json({ value: 'private-project-key', projectId, workspaceId }),
    diagnose: async () => ({ status: 'diagnostic_passed', hostVerification: 'required' }) });
  const result = await f.run(['update', '--root', root]);
  assert.equal(result.code, 0, JSON.stringify(result.json));
  assert.equal(result.json.scope, undefined);
  assert.equal(result.json.status, 'updated');
  assert.equal(await readFile(globalConfig, 'utf8'), globalBefore);
  const rejected = await f.run(['update', '--root', root, '--client', 'codex']);
  assert.equal(rejected.code, 1);
});

test('both scopes on one machine: each folder follows its own binding', async t => {
  const f = await fixture(t);
  const ws = await f.register('codex');
  const globalRoot = await f.folder('global-project');
  await f.bind(globalRoot, 'codex', ws);
  await f.pinCodex(ws, '0.7.0');
  const localRoot = await f.folder('local-project');
  await writeFile(join(localRoot, 'foundocs.json'), JSON.stringify({ project_id: randomUUID() }));
  const before = await snapshot(localRoot);
  const local = await f.run(['update', '--root', localRoot]);
  assert.equal(local.code, 1);
  assert.match(local.json.message, /No installation is recorded/);
  assert.deepEqual(await snapshot(localRoot), before);
  const global = await f.run(['update', '--root', globalRoot]);
  assert.equal(global.json.scope, 'global');
});

test('codex and gemini share a global binding root: receipts pick the owning client, otherwise --client decides', async t => {
  const f = await fixture(t);
  const codex = await f.register('codex');
  // The same workspace registered for Gemini too.
  await writeFile(join(f.storage, 'global/gemini.json'), await readFile(join(f.storage, 'global/codex.json'), 'utf8'));
  const root = await f.folder('shared');
  await f.bind(root, 'codex', codex);
  await f.pinCodex(codex, '0.7.0');
  const picked = await f.run(['update', '--root', root]);
  assert.equal(picked.code, 0, JSON.stringify(picked.json));
  assert.deepEqual(picked.json.clients.map(item => item.client), ['codex']);

  const legacy = await f.folder('legacy-shared');
  await writeFile(join(legacy, 'foundocs.json'), JSON.stringify({ workspace_id: codex.id, project_id: randomUUID() }));
  const ambiguous = await f.run(['update', '--root', legacy]);
  assert.equal(ambiguous.code, 1);
  assert.equal(ambiguous.json.stage, 'selection');
  assert.deepEqual(ambiguous.json.clients, ['codex', 'gemini']);
  const chosen = await f.run(['update', '--root', legacy, '--client', 'gemini']);
  assert.equal(chosen.code, 0, JSON.stringify(chosen.json));
  assert.deepEqual(chosen.json.clients.map(item => item.client), ['gemini']);
});
