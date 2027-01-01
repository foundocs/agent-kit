import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, readFile, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { botFixture } from './bot-fixture.mjs';
import { dirname, join } from 'node:path';
import { onboardBots, withBots, botTools } from '../src/bot-profile.mjs';

test('unadvertised bot support never changes a legacy tool call', async () => {
  const args = { name: 'create_doc', arguments: { project_id: randomUUID(), requestId: randomUUID() } };
  const result = await withBots(args, { projectId: args.arguments.project_id, root: '.', send: async wire => wire });
  assert.equal(result, args);
  const tool = { name: 'create_doc', inputSchema: { properties: {} } };
  assert.ok(botTools([tool])[0].inputSchema.properties.asBot);
  assert.deepEqual(tool.inputSchema.properties, {});
});

test('preferences live outside Git, are per account and host, and one-off choices never change defaults', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'bot-test-'));
  const home = process.platform === 'win32' ? 'USERPROFILE' : 'HOME';
  const old = process.env[home];
  process.env[home] = dir;
  t.after(async () => {
    if (old === undefined) delete process.env[home]; else process.env[home] = old;
    await rm(dir, { recursive: true, force: true });
  });
  const root = join(dir, 'checkout');
  await mkdir(root);
  const projectId = randomUUID();
  const profiles = ['Dot', 'Muse'].map(name => ({ id: randomUUID(), name }));
  t.mock.method(globalThis, 'fetch', async () => Response.json({ profiles }));
  const run = (client, args, scope = 'a'.repeat(64)) => withBots({
    name: args.action ? 'bot_profile' : 'create_doc', arguments: { ...args, project_id: projectId },
  }, { root, client, scope, projectId, url: new URL('https://example.test/mcp'),
    credential: async () => 'test', send: async wire => wire });
  const author = async (...args) => (await run(...args))._meta?.['io.foundocs/bot']?.id;
  await Promise.all([run('codex', { action: 'use', name: 'Dot' }), run('claude', { action: 'use', name: 'Muse' })]);
  assert.equal(await author('codex', { asBot: 'Muse' }), profiles[1].id);
  assert.equal(await author('codex', {}), profiles[0].id);
  assert.equal(await author('codex', {}, 'b'.repeat(64)), undefined);
  for (const client of ['gemini', 'grok-bot', 'generic']) {
    assert.equal(await author(client, {}), undefined);
    await run(client, { action: 'use', name: 'Muse' });
    assert.equal(await author(client, {}), profiles[1].id);
    await run(client, { action: 'clear' });
  }
  assert.equal((await run('codex', { asBot: 'missing' })).isError, true);
  await run('codex', { action: 'clear' });
  assert.equal(await author('codex', {}), undefined);
  assert.equal(await author('claude', {}), profiles[1].id);
  assert.deepEqual(await readdir(root), []);
  await mkdir(join(dir, '.config', '.git'));
  assert.equal((await run('codex', { action: 'use', name: 'Dot' })).isError, true);
  assert.equal(await author('codex', {}), undefined);
  const settings = join(dir, '.config', 'foundocs', 'bots');
  const files = await readdir(settings);
  const states = await Promise.all(files.map(async file => JSON.parse(await readFile(join(settings, file), 'utf8'))));
  assert.deepEqual(states.filter(state => state.id).map(state => state.id), [profiles[1].id]);
  assert.equal(states.filter(state => state.mode === 'human').length, 4);
  const [file] = files;
  if (process.platform !== 'win32') assert.equal((await stat(join(settings, file))).mode & 0o777, 0o600);
});

test('legacy ID is read unchanged only in the exact scope, and clear suppresses migration', async t => {
  const f = await botFixture(t, ['Codex']);
  const { id } = f.profiles[0];
  await mkdir(dirname(f.path), { recursive: true });
  await writeFile(f.path, JSON.stringify({ id }));
  assert.deepEqual((await f.run())._meta['io.foundocs/bot'], { id, fallback: true });
  await onboardBots(f.options);
  assert.deepEqual(await f.state(), { id });
  for (const delta of [{ projectId: randomUUID() }, { scope: 'b'.repeat(64) }, { client: 'claude' },
    { root: join(f.home, 'project2') }, { url: new URL('https://other.test') }]) {
    if (delta.root) await mkdir(delta.root);
    assert.equal((await f.run({}, 'get_doc', { ...f.options, ...delta }))._meta, undefined);
  }
  assert.equal((await f.run({ action: 'clear' }, 'bot_profile')).isError, false);
  assert.equal((await f.state()).mode, 'human');
  assert.equal((await f.run())._meta, undefined);
  assert.deepEqual(f.prompts, []);
});

test('either missing TTY or CI skips onboarding and migration without profile requests', async t => {
  const f = await botFixture(t);
  for (const [input, output, ci] of [[false, true, ''], [true, false, ''], [true, true, 'true'], [true, true, '1']]) {
    process.stdin.isTTY = input;
    process.stdout.isTTY = output;
    process.env.CI = ci;
    assert.equal(await onboardBots(f.options), false);
    assert.equal((await f.run()).name, 'capture_episode');
  }
  assert.deepEqual(f.prompts, []);
  assert.deepEqual(f.commands, []);
  await assert.rejects(f.state(), { code: 'ENOENT' });
});

for (const kind of ['git', 'directory symlink', 'file symlink']) test('unsafe settings reject reads and writes: ' + kind,
  { skip: process.platform === 'win32' && kind !== 'git' }, async t => {
    const f = await botFixture(t, ['Codex']);
    await mkdir(dirname(f.path), { recursive: true });
    const target = join(f.home, 'target');
    const data = JSON.stringify({ id: f.profiles[0].id });
    if (kind === 'directory symlink') {
      await rm(dirname(f.path), { recursive: true });
      await mkdir(target);
      await symlink(target, dirname(f.path));
    } else if (kind === 'git') await mkdir(join(f.home, '.config', '.git'));
    else { await writeFile(target, data); await symlink(target, f.path); }
    if (kind !== 'file symlink') await writeFile(f.path, data);
    assert.equal((await f.run({}, 'get_doc'))._meta, undefined);
    await assert.rejects(onboardBots(f.options));
    assert.equal((await f.run({ action: 'clear' }, 'bot_profile')).isError, true);
    assert.equal(await readFile(f.path, 'utf8'), data);
    assert.deepEqual(f.prompts, []);
  });

test('mode or promptedAt alone prevents repeat onboarding', async t => {
  const f = await botFixture(t);
  await mkdir(dirname(f.path), { recursive: true });
  for (const state of [{ mode: 'human' }, { mode: 'keep' }, { promptedAt: new Date().toISOString() }]) {
    await writeFile(f.path, JSON.stringify(state));
    await onboardBots(f.options);
    assert.equal((await f.run()).name, 'capture_episode');
    assert.deepEqual(await f.state(), state);
  }
  assert.deepEqual(f.prompts, []);
  assert.deepEqual(f.commands, []);
});

test('explicit management keeps the default on update and clears it on deletion', async t => {
  const f = await botFixture(t);
  const manage = async args => {
    const response = await f.run(args, 'bot_profile');
    assert.equal(response.isError, false);
    return response.structuredContent.data.defaultProfile;
  };
  const { id } = await manage({ action: 'create', name: 'Dot', useNow: true });
  assert.equal((await manage({ action: 'list' })).id, id);
  assert.equal((await manage({ action: 'update', id, name: 'Muse' })).name, 'Muse');
  assert.equal((await f.state()).id, id);
  assert.equal(await manage({ action: 'delete', id }), null);
  assert.equal((await f.state()).mode, 'human');
  assert.equal((await f.run())._meta, undefined);
  assert.deepEqual(f.prompts, []);
});

const botCall = async (f, args) => (await f.run(args, 'bot_profile')).structuredContent;

test('FOU-671: explicitly switching after onboarding offers the existing account profiles without replacing a saved author', async t => {
  const f = await botFixture(t, ['Muse', 'Alex의 Claude Code']);
  const [current, match] = f.profiles;
  await botCall(f, { action: 'use', id: current.id });
  const before = await f.state();
  f.commands.length = 0;
  assert.deepEqual((await botCall(f, { action: 'suggest' })).data, { configured: true });
  const result = await botCall(f, { action: 'suggest', purpose: 'switch', language: 'ko', host: 'Claude Code' });
  assert.deepEqual(result.data.profiles, [current, match]);
  assert.equal(result.data.configured, true);
  assert.deepEqual(result.data.defaultProfile, current);
  assert.equal(result.data.suggestion.name, 'Alex의 Claude Code');
  assert.equal(result.data.suggestion.existingId, match.id);
  assert.deepEqual(f.commands, [{ action: 'list', includeDisplayName: true }]);
  assert.deepEqual(await f.state(), before);
  assert.equal((await f.run())._meta['io.foundocs/bot'].id, current.id);
  await botCall(f, { action: 'use', id: match.id });
  assert.equal((await f.run())._meta['io.foundocs/bot'].id, match.id);
  assert.equal((await botCall(f, { action: 'clear' })).data.defaultProfile, null);
  assert.equal((await f.run())._meta, undefined);
});

test('FOU-671: switching after choosing personal attribution waits for consent and never guesses an unknown host', async t => {
  const f = await botFixture(t);
  await botCall(f, { action: 'clear' });
  const before = await f.state();
  const choice = { action: 'suggest', purpose: 'switch' };
  const { data } = await botCall(f, choice);
  assert.equal(data.suggestion.name, "Alex's Codex");
  assert.equal(data.defaultProfile, null);
  assert.equal((await botCall(f, { ...choice, host: 'unknown' })).data.suggestion, null);
  assert.equal((await botCall(f, { ...choice, action: 'create', name: 'Unexpected', useNow: true })).ok, false);
  assert.deepEqual(f.profiles, []);
  assert.deepEqual(await f.state(), before);
  const selected = await botCall(f, { action: 'create', name: 'Team helper', useNow: true });
  assert.equal(selected.data.defaultProfile.name, 'Team helper');
  assert.equal((await f.run())._meta['io.foundocs/bot'].id, selected.data.defaultProfile.id);
});

test('suggestions use reliable host identity without changing installation or exposing raw account data', async t => {
  const f = await botFixture(t);
  for (const [client, host, label, image = 'Aveltar'] of [
    ['codex', undefined, 'Codex', 'Codex'], ['claude', undefined, 'Claude Code', 'Claude'],
    ['generic', 'Claude Desktop', 'Claude', 'Claude'], ['claude', 'Claude', 'Claude', 'Claude'],
    ['generic', 'Claude Code', 'Claude Code', 'Claude'], ['generic', 'ChatGPT', 'ChatGPT'],
    ['gemini', 'Gemini CLI', 'Gemini', 'Gemini'], ['gemini', 'Antigravity', 'Antigravity'],
    ['gemini', undefined, 'Gemini', 'Gemini'], ['generic', 'Cursor', 'Cursor'],
    ['grok-bot', undefined, 'Grok', 'Grok Bot'], ['generic', 'Grok', 'Grok', 'Grok Bot'],
    ['generic', undefined, 'Agent'], ['generic', 'unknown', 'Agent'],
  ]) {
    f.options.client = client;
    const { data } = await botCall(f, { action: 'suggest', host, language: 'en' });
    assert.deepEqual(data, { configured: false, profiles: [], suggestion: {
      name: "Alex's " + label, image, existingId: null, question: "Would you like to use 'Alex's " + label + "'?",
    } });
  }
  assert.ok(f.commands.every(c => c.action === 'list' && c.includeDisplayName));
  assert.deepEqual(f.profiles, []);
  await assert.rejects(f.state(), { code: 'ENOENT' });
});

test('Korean, Unicode limit, missing name and old strict servers', async t => {
  const f = await botFixture(t);
  const ko = async () => (await botCall(f, { action: 'suggest', language: 'ko' })).data.suggestion;
  let displayName = '벨로퍼트';
  globalThis.fetch.mock.mockImplementation(async () => Response.json({ displayName, profiles: [] }));
  assert.equal((await ko()).question, "'벨로퍼트의 Codex'로 할까요?");
  displayName = '😀'.repeat(30);
  assert.equal((await ko()).name, '😀'.repeat(16) + '의 Codex');
  displayName = 'a'.repeat(32) + 'q\u0301';
  assert.equal((await ko()).name, 'a'.repeat(32) + '의 Codex');
  for (displayName of [null, '  ', undefined, 'x\ny']) assert.equal(await ko(), null);
  const calls = [];
  globalThis.fetch.mock.mockImplementation(async (_, init) => {
    calls.push(JSON.parse(init.body));
    return calls.length === 1 ? new Response(null, { status: 400 }) : Response.json({ profiles: [] });
  });
  assert.equal(await ko(), null);
  assert.deepEqual(calls, [{ action: 'list', includeDisplayName: true }, { action: 'list' }]);
});

test('NFC and case-insensitive matches and racing creates require a separate use decision', async t => {
  const f = await botFixture(t);
  const existing = { id: randomUUID(), name: "ÉVA'S CODEX" };
  let profiles = [existing];
  const calls = [];
  globalThis.fetch.mock.mockImplementation(async (_, init) => {
    const command = JSON.parse(init.body);
    calls.push(command.action);
    if (command.action === 'create') {
      profiles = [existing];
      return new Response(null, { status: 409 });
    }
    return Response.json({ profiles, displayName: 'E\u0301va' });
  });
  const { data } = await botCall(f, { action: 'suggest' });
  assert.equal(data.suggestion.existingId, existing.id);
  const create = () => botCall(f, { action: 'create', name: "Éva's Codex", useNow: true });
  assert.deepEqual((await create()).error.existing, existing);
  assert.deepEqual(calls, ['list', 'list']);
  profiles = [];
  assert.deepEqual((await create()).error.existing, existing);
  assert.deepEqual(calls.slice(-3), ['list', 'create', 'list']);
  await assert.rejects(f.state(), { code: 'ENOENT' });
  await botCall(f, { action: 'use', id: existing.id });
  assert.deepEqual((await botCall(f, { action: 'suggest' })).data, { configured: true });
  assert.equal((await f.state()).id, existing.id);
});

test('terminal cancellation and own name never create, saved human choice skips even the lookup', async t => {
  const f = await botFixture(t);
  process.env.LC_ALL = 'ko_KR.UTF-8';
  f.answers.push('', '3', 'Muse', '아니요', '1');
  await assert.rejects(onboardBots(f.options));
  await assert.rejects(onboardBots(f.options));
  await onboardBots(f.options);
  assert.match(f.prompts[0], /'Alex의 Codex'로 할까요\?/);
  assert.equal((await f.state()).mode, 'human');
  assert.deepEqual((await botCall(f, { action: 'suggest' })).data, { configured: true });
  assert.deepEqual(f.commands.map(c => c.action), ['list', 'list', 'list']);
});

test('terminal accepts a custom name only after confirmation', async t => {
  const f = await botFixture(t);
  f.answers.push('3', 'Muse Team', 'yes');
  await onboardBots(f.options);
  assert.match(f.prompts[2], /Would you like to use 'Muse Team'\?/);
  assert.deepEqual(f.commands[1], { action: 'create', name: 'Muse Team', image: 'Codex' });
  assert.equal((await f.state()).id, f.profiles[0].id);
});

test('terminal offers the existing suggestion without creating or renaming it', async t => {
  const f = await botFixture(t, ["ALEX'S CODEX"]);
  f.answers.push('2');
  await onboardBots(f.options);
  assert.match(f.prompts[0], /Existing bot \(ALEX'S CODEX\)/);
  assert.doesNotMatch(f.prompts[0], /New bot/);
  assert.equal((await f.state()).id, f.profiles[0].id);
  assert.deepEqual(f.commands.map(c => c.action), ['list']);
});

test('terminal on an old server asks for a name and never invents one', async t => {
  const f = await botFixture(t);
  globalThis.fetch.mock.mockImplementation(async (_, init) => {
    const cmd = JSON.parse(init.body);
    f.commands.push(cmd);
    return cmd.includeDisplayName ? new Response(null, { status: 400 }) : Response.json({ profiles: [] });
  });
  f.answers.push('1');
  await onboardBots(f.options);
  assert.match(f.prompts[0], /What name would you like to use\?/);
  assert.doesNotMatch(f.prompts[0], /New bot|Alex/);
  assert.deepEqual(f.commands, [{ action: 'list', includeDisplayName: true }, { action: 'list' }]);
});

test('host image is applied to a confirmed create without sending host metadata to the server', async t => {
  const f = await botFixture(t);
  const result = await botCall(f, { action: 'create', host: 'Grok Bot', name: "Alex's Grok", useNow: true });
  assert.equal(result.data.defaultProfile.id, f.profiles[0].id);
  assert.deepEqual(f.commands[1], { action: 'create', name: "Alex's Grok", image: 'Grok Bot' });
});

test('terminal accepts a suggestion with yes and preserves legacy keep choice', async t => {
  const a = await botFixture(t);
  a.answers.push('yes');
  await onboardBots(a.options);
  assert.deepEqual(a.profiles.map(p => p.name), ["Alex's Codex"]);

  const existing = await botFixture(t, ["alex's codex"]);
  existing.answers.push('예');
  await onboardBots(existing.options);
  assert.equal(existing.profiles.length, 1);
  assert.equal((await existing.state()).id, existing.profiles[0].id);
  assert.match(existing.prompts[0], /already exists/);

  const legacy = await botFixture(t);
  legacy.answers.push('4');
  const result = await legacy.run();
  assert.equal((await legacy.state()).mode, 'keep');
  assert.equal(legacy.profiles.length, 0);
  assert.equal(result._meta, undefined);
  await legacy.run();
  assert.equal(legacy.prompts.length, 1);
});

test('terminal language follows the saved account language', async t => {
  const f = await botFixture(t);
  globalThis.fetch.mock.mockImplementation(async () => Response.json({ profiles: [], displayName: '민준', language: 'ko' }));
  f.answers.push('1');
  await onboardBots(f.options);
  assert.match(f.prompts[0], /'민준의 Codex'로 할까요\?/);
});

test('shared gemini client defaults to Gemini unless Antigravity is reliably reported', async t => {
  for (const [language, host, expected] of [
    ['ko', undefined, '민준의 Gemini'],
    ['en', undefined, "민준's Gemini"],
    ['ko', 'Antigravity', '민준의 Antigravity'],
    ['en', 'Antigravity', "민준's Antigravity"],
  ]) {
    const f = await botFixture(t);
    f.options.client = 'gemini';
    globalThis.fetch.mock.mockImplementation(async () => Response.json({ profiles: [], displayName: '민준', language }));
    const { data } = await botCall(f, { action: 'suggest', language, ...(host === undefined ? {} : { host }) });
    assert.equal(data.suggestion.name, expected);
    if (host === undefined) {
      f.answers.push('1');
      await onboardBots(f.options);
      assert.ok(f.prompts[0].includes(expected));
    }
    assert.deepEqual(f.profiles, []);
  }
  const unknown = await botFixture(t);
  unknown.options.client = 'generic';
  assert.equal((await botCall(unknown, { action: 'suggest', language: 'en' })).data.suggestion.name, "Alex's Agent");
});
