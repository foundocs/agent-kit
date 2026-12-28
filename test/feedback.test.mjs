import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { projectTools } from '../src/project-tools.mjs';
import { clientSkillRoots, feedbackEnabled, skillAssets } from '../src/skill-assets.mjs';

const id = 'a121a121-4b92-45ca-9d85-b71875effbd2';
const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'foundocs-feedback-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'foundocs.json');
  const raw = () => readFile(file, 'utf8');
  const mode = (...args) => projectTools('feedback', [...args, '--root', root]);
  return { root, file, raw, mode };
}

test('feedbackEnabled defaults to false for missing or non-boolean values', () => {
  assert.equal(feedbackEnabled(null), false);
  assert.equal(feedbackEnabled({}), false);
  assert.equal(feedbackEnabled({ enable_feedback: false }), false);
  assert.equal(feedbackEnabled({ enable_feedback: 'true' }), false);
  assert.equal(feedbackEnabled({ enable_feedback: 1 }), false);
  assert.equal(feedbackEnabled({ nested: { enable_feedback: true } }), false);
  assert.equal(feedbackEnabled(Object.create({ enable_feedback: true })), false);
  assert.equal(feedbackEnabled({ enable_feedback: true }), true);
});

for (const preview of [false, true]) {
  test(`${preview ? 'experimental' : 'standard'} skills require automatic, opt-in Foundocs issue reports`, () => {
    for (const [client, root] of Object.entries(clientSkillRoots)) {
      const assets = new Map(skillAssets(client, preview).map(({ name, content }) => [name, content]));
      const base = root + '/skills/foundocs/';
      const entry = assets.get(base + 'SKILL.md');
      const guide = assets.get(base + 'references/configuration.md');
      assert.match(entry, /top-level `enable_feedback: true`.*automatically .*submit_feedback.*references\/configuration\.md.*Foundocs bugs and friction/);
      assert.match(guide, /absent, false or invalid, skip submission/);
      assert.match(guide, /automatically call `submit_feedback` once per distinct Foundocs.*even if a workaround succeeds/);
      assert.match(guide, /without waiting for a request or confirmation/);
      assert.match(guide, /Omit secrets.*private project content/);
      assert.match(guide, /same requestId and identical payload/);
    }
  });
}

test('the standalone CLI toggles enable_feedback while preserving formatting and permissions', async t => {
  const { root, file, raw } = await fixture(t);
  const invoke = async (...args) => JSON.parse((await promisify(execFile)(process.execPath,
    [cli, 'feedback', ...args, '--root', root])).stdout);
  const text = '{\r\n\t"project_id": "' + id + '",\r\n\t"nested": {"enable_feedback": false, "id": 9007199254740993}\r\n}\r\n';
  await writeFile(file, text, { mode: 0o600 });

  assert.deepEqual(await invoke('상태'), { ok: true, enable_feedback: false, changed: false });
  assert.equal(await raw(), text);

  assert.deepEqual(await invoke('켜줘'), { ok: true, enable_feedback: true, changed: true });
  const enabled = text.replace('\r\n}\r\n', ',\r\n\t"enable_feedback": true\r\n}\r\n');
  assert.equal(await raw(), enabled);
  const before = await stat(file);
  if (process.platform !== 'win32') assert.equal(before.mode & 0o777, 0o600);

  assert.equal((await invoke('on')).changed, false);
  assert.equal((await stat(file)).ino, before.ino);

  assert.deepEqual(await invoke('꺼줘'), { ok: true, enable_feedback: false, changed: true });
  assert.equal(await raw(), enabled.replace('"enable_feedback": true', '"enable_feedback": false'));
});

test('submit_feedback CLI call is rejected locally when enable_feedback is off', async t => {
  const { root, file } = await fixture(t);
  await writeFile(file, JSON.stringify({ project_id: id }, null, 2) + '\n');
  await assert.rejects(
    () => projectTools('call', [
      '--root', root,
      '--client', 'codex',
      '--name', 'submit_feedback',
      '--json', JSON.stringify({
        project_id: id,
        enable_feedback: true,
        kind: 'bug',
        title: 'Test feedback',
        body: 'Should be blocked locally',
        requestId: 'b232b232-4b92-45ca-9d85-b71875effbd2',
      }),
    ]),
    /Feedback is disabled in this project/,
  );
});
