import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectRuntimeModel, validModelName } from '../src/model-detect.mjs';

const codexThread = '01a2c174-42e5-7053-975c-170d18d36cd9';
const claudeSession = '5f0c2d1e-1111-4222-8333-444455556666';
const grokSession = '01a2c173-cfc3-70b2-bd4f-480566fea8b3';

async function fixture() {
  const home = await mkdtemp(join(tmpdir(), 'foundocs-model-'));
  const codex = join(home, 'codex', 'sessions', '2026', '12', '29');
  await mkdir(codex, { recursive: true });
  await writeFile(join(codex, `rollout-2026-12-29T19-59-11-${codexThread}.jsonl`), [
    { type: 'session_meta', payload: { id: codexThread, model_provider: 'openai' } },
    { type: 'turn_context', payload: { model: 'gpt-6.3-astra' } },
    { type: 'turn_context', payload: { model: 'gpt-6.4-mini' } },
    { type: 'response_item', payload: { type: 'message' } },
  ].map(e => JSON.stringify(e)).join('\n') + '\n{"type":"turn_con');
  const claude = join(home, 'claude', 'projects', '-work-app');
  await mkdir(claude, { recursive: true });
  await writeFile(join(claude, `${claudeSession}.jsonl`), [
    { type: 'user', sessionId: claudeSession },
    { type: 'assistant', sessionId: claudeSession, message: { model: 'claude-opus-4-8' } },
    { type: 'assistant', sessionId: claudeSession, isSidechain: true, message: { model: 'claude-haiku-4-5' } },
    { type: 'assistant', sessionId: claudeSession, message: { model: '<synthetic>' } },
  ].map(e => JSON.stringify(e)).join('\n'));
  const grok = join(home, 'grok', 'sessions', '%2Fwork', grokSession);
  await mkdir(grok, { recursive: true });
  await writeFile(join(grok, 'summary.json'), JSON.stringify({ current_model_id: 'grok-4.7' }));
  return { CODEX_HOME: join(home, 'codex'), CLAUDE_CONFIG_DIR: join(home, 'claude'), GROK_HOME: join(home, 'grok') };
}

test('detects the Codex model from the latest turn context', async () => {
  const env = await fixture();
  assert.deepEqual(await detectRuntimeModel({ ...env, CODEX_THREAD_ID: codexThread }), { model: 'gpt-6.4-mini', source: 'runtime' });
});

test('detects the Claude Code model from the last main-thread assistant message', async () => {
  const env = await fixture();
  assert.deepEqual(await detectRuntimeModel({ ...env, CLAUDE_CODE_SESSION_ID: claudeSession }), { model: 'claude-opus-4-8', source: 'runtime' });
});

test('detects the Grok model from the session summary', async () => {
  const env = await fixture();
  assert.deepEqual(await detectRuntimeModel({ ...env, GROK_SESSION_ID: grokSession }), { model: 'grok-4.7', source: 'runtime' });
});

test('records nothing when the host is unknown, ambiguous, missing or the ID is unsafe', async () => {
  const env = await fixture();
  assert.equal(await detectRuntimeModel({ ...env }), undefined);
  assert.equal(await detectRuntimeModel({ ...env, GEMINI_CLI: '1' }), undefined);
  assert.equal(await detectRuntimeModel({ ...env, CODEX_THREAD_ID: codexThread, GROK_SESSION_ID: grokSession }), undefined);
  assert.equal(await detectRuntimeModel({ ...env, CODEX_THREAD_ID: '01a2c174-0000-7053-975c-000000000000' }), undefined);
  assert.equal(await detectRuntimeModel({ ...env, CLAUDE_CODE_SESSION_ID: '../../../etc/passwd' }), undefined);
});

test('accepts only plain model identifiers', () => {
  assert.equal(validModelName(' gpt-6.3-astra '), 'gpt-6.3-astra');
  assert.equal(validModelName('Claude Opus 4.8'), 'Claude Opus 4.8');
  for (const bad of ['', '<script>', 'a\nb', 'x'.repeat(101), 42, null, '-leading']) assert.equal(validModelName(bad), undefined);
});
