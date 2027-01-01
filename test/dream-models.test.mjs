import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { modelMode } from '../skills/foundocs/scripts/dream-models.mjs';
import { clientSkillRoots, skillAssets } from '../src/skill-assets.mjs';

const version = '1.2.3';
const now = Date.UTC(2026, 10, 21);
const month = 30 * 24 * 60 * 60 * 1000;
const timestamp = age => new Date(now - age).toISOString();
const release = time => Response.json({
  name: 'foundocs', 'dist-tags': { latest: '1.2.4' },
  time: { [version]: time, '1.2.4': timestamp(0), modified: timestamp(0) },
});

test('family preferences expire only after 30 days from publication of the installed version', async () => {
  for (const host of ['codex', 'claude']) {
    for (const [age, expected] of [[0, 'families'], [month, 'families'], [month + 1, 'tiers'], [-1, 'tiers']]) {
      let request;
      const fetcher = async (url, options) => {
        request = { url, options };
        return release(timestamp(age));
      };
      assert.equal(await modelMode(host, version, { now, fetcher }), expected);
      assert.equal(request.url, 'https://registry.npmjs.org/foundocs');
      assert.equal(request.options.redirect, 'error');
      assert.ok(request.options.signal instanceof AbortSignal);
      assert.deepEqual(request.options.headers, { Accept: 'application/json' });
    }
  }
});

test('use live tiers without guessing or sending host data on lookup failure', async () => {
  for (const fetcher of [
    () => release(undefined), () => release('yesterday'), () => release('2026-09-31T00:00:00.000Z'),
    () => Response.json({ name: 'other', time: { [version]: timestamp(0) } }),
    () => new Response('invalid'), () => new Response('', { status: 503 }),
    () => { throw new Error('offline'); },
  ]) assert.equal(await modelMode('codex', version, { now, fetcher }), 'tiers');

  let attempts = 0;
  const fetcher = () => { attempts++; return release(timestamp(0)); };
  for (const host of ['generic', 'gemini', 'grok-bot', 'other']) {
    assert.equal(await modelMode(host, version, { now, fetcher }), 'tiers');
  }
  assert.equal(await modelMode('claude', 'latest', { now, fetcher }), 'tiers');
  assert.equal(attempts, 0);
});

test('the installed script resolves its own release through a linked directory', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dream models-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const base = join(root, '.agents/skills/foundocs');
  await mkdir(join(base, 'scripts'), { recursive: true });
  for (const { name, content } of skillAssets('codex')) {
    if (/\/foundocs\/(scripts\/.*|release\.json)$/.test(name)) await writeFile(join(root, name), content);
  }
  const link = join(root, 'linked');
  await symlink(base, link, 'junction');
  const mock = join(root, 'registry.mjs');
  await writeFile(mock, `import pkg from './.agents/skills/foundocs/release.json' with { type: 'json' };
    globalThis.fetch = async () => Response.json({name: 'foundocs', time: {[pkg.version]: new Date(Date.now() - 10000).toISOString()}});`);
  const run = () => execFileSync(process.execPath, ['--import', mock, join(link, 'scripts/dream-models.mjs'), 'codex'], { encoding: 'utf8' }).trim();
  assert.equal(run(), 'families');
  await writeFile(mock, 'globalThis.fetch = () => { throw Error("offline") };');
  await rm(join(base, 'release.json'));
  assert.equal(run(), 'tiers');
});

for (const preview of [false, true]) test('role selection and privacy rules ship to every host, preview=' + preview, () => {
  for (const [host, prefix] of Object.entries(clientSkillRoots)) {
    const files = new Map(skillAssets(host, preview).map(({ name, content }) => [name, content]));
    const base = prefix + '/skills/foundocs/';
    const ref = name => files.get(base + 'references/' + name + '.md');
    assert.ok(files.get(base + 'scripts/dream-models.mjs'));
    assert.match(ref('dreaming'), /new run or explicit resume.*dream-models\.md.*before.*consent/);
    const plan = ref('dream-models');
    assert.match(plan, /explicit model and effort first.*older releases/);
    assert.match(plan, /Luna low \| haiku/);
    assert.match(plan, /Sol medium \| sonnet/);
    assert.match(plan, /Astra high \| opus/);
    assert.match(plan, /Only escalate the unresolved parts/);
    assert.match(plan, /review documents in this chat.*Without lightweight delegation, defer conversation extraction/);
    assert.match(plan, /Never pass raw history to document reviewers/);
    assert.match(ref('dream-conversations'), /actual host and selected lightweight model/);
    assert.match(ref('dream-conversations'), /conversationConsent: true.*explicit approval/);
    assert.doesNotMatch(ref('dream-conversations'), /gpt-6-luna|model: "haiku"/);
  }
});
