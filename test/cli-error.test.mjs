import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseArgs } from 'node:util';
import { ProtocolError, ProtocolErrorCode } from '@modelcontextprotocol/server';
import { cliError } from '../src/cli-error.mjs';
import { SetupError } from '../src/setup.mjs';

const secret = '/private/path https://private.example Authorization: Bearer secret-token {"password":"secret"}';
const failure = code => Object.assign(new Error(secret), { code, path: secret, syscall: secret, hostname: secret });
const diagnostic = 'Run foundocs doctor --root ROOT for diagnostics.';
const preserved = 'existing files and saved credentials are preserved.';
const network = code => ({ stage: 'network', code,
  message: `Network request failed (${code}). Check network access and sandbox network permissions. ${diagnostic}` });
const filesystem = code => ({ stage: 'filesystem', code,
  message: `Filesystem operation failed (${code}). Check read/write permissions for the project folder and private Foundocs storage. Rerun with the required permission; ${preserved}` });
const local = { stage: 'local', message: `Local operation failed. Check permissions and rerun; ${preserved} ${diagnostic}` };

test('fetch failures expose only a recognized nested network code', () => {
  for (const code of ['EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT',
    'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID']) {
    const cause = new TypeError('fetch failed', { cause: failure(code) });
    assert.deepEqual(cliError(new Error(secret, { cause })), network(code));
  }
});

test('sandbox socket denials are network failures', () => {
  for (const code of ['EPERM', 'EACCES']) {
    assert.deepEqual(cliError({ code, syscall: 'connect', address: secret }), network(code));
  }
});

test('aggregate failures include nested causes and traversal is bounded', () => {
  const aggregate = new AggregateError([failure(secret), new Error(secret, { cause: failure('ECONNREFUSED') })], secret);
  aggregate.cause = aggregate;
  assert.deepEqual(cliError(aggregate), network('ECONNREFUSED'));
  const cycle = failure(secret);
  cycle.cause = cycle;
  assert.deepEqual(cliError(cycle), local);
  let deep = failure('EACCES');
  for (let i = 0; i < 100; i++) deep = new Error(secret, { cause: deep });
  assert.deepEqual(cliError(deep), local);
});

test('file errors never disclose paths and ENOENT requires path context', () => {
  for (const code of ['EACCES', 'EPERM', 'EROFS', 'ENOSPC', 'EMFILE', 'ENOENT', 'EISDIR', 'ENOTDIR', 'ELOOP']) {
    assert.deepEqual(cliError(failure(code)), filesystem(code));
  }
  assert.deepEqual(cliError({ code: 'ENOENT' }), local);
});

test('unknown errors and untrusted code lookalikes give only fixed diagnostic advice', () => {
  for (const code of [undefined, null, 401, secret, 'PRIVATE_TOKEN', 'ERR_TLS_SECRET', 'UND_ERR_SECRET',
    'EACCES\n', 'eacces', 'constructor', ['EACCES'], { toString() { throw new Error(secret); } }]) {
    assert.deepEqual(cliError(Object.assign(failure(code), { data: { code, headers: secret } }), secret), local);
  }
  assert.deepEqual(cliError(null), local);
  assert.deepEqual(cliError(secret), local);
});

test('only known bridge categories survive ProtocolError sanitization', () => {
  const bridge = code => new ProtocolError(ProtocolErrorCode.InternalError, secret, { code, tool: secret, remoteCode: secret });
  for (const code of ['CONNECTION_ERROR', 'REQUEST_TIMEOUT']) assert.deepEqual(cliError(bridge(code)), network(code));
  assert.deepEqual(cliError(bridge('UNAUTHENTICATED')), { stage: 'remote', code: 'UNAUTHENTICATED',
    message: `Remote MCP request failed (UNAUTHENTICATED). ${diagnostic}` });
  assert.deepEqual(cliError(bridge('EACCES')), local);
});

test('SetupError retains its stage, message and details even with a system cause', () => {
  const error = new SetupError('runtime', 'Check private storage.', { retryable: false });
  error.cause = failure('EACCES');
  assert.deepEqual(cliError(error), { stage: 'runtime', message: error.message, retryable: false });
});

test('parseArgs keeps its input diagnostics without exposing values', () => {
  for (const [args, message] of [
    [['--unknown', secret], 'Unknown option --unknown. See foundocs --help.'],
    [['--root'], 'Missing or invalid option value for --root. See foundocs --help.'],
    [[secret], 'Unexpected positional argument. See foundocs --help.'],
    [['--rules'], '--rules is not valid for context. Run call --rules --root ROOT --client HOST --session-id UUID separately.'],
  ]) {
    assert.throws(() => parseArgs({ args, options: { root: { type: 'string' } } }), error => {
      assert.deepEqual(cliError(error, 'context'), { stage: 'input', message });
      return true;
    });
  }
});

test('call --rules reports unreadable foundocs.json on one stderr line', {
  skip: process.platform === 'win32' || process.getuid?.() === 0,
}, async t => {
  const root = await mkdtemp(join(process.cwd(), '.private-project-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const binding = join(root, 'foundocs.json');
  await writeFile(binding, '{}');
  await chmod(binding, 0);
  const stdout = await open(join(root, 'stdout'), 'w');
  const stderr = await open(join(root, 'stderr'), 'w');
  t.after(() => Promise.all([stdout.close(), stderr.close()]));
  const result = spawnSync(process.execPath, ['src/cli.mjs', 'call', '--root', root, '--client', 'codex',
    '--rules', '--session-id', '12345678-1234-4234-8234-123456789abc'], { stdio: ['ignore', stdout.fd, stderr.fd] });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(await readFile(join(root, 'stdout'), 'utf8'), '');
  assert.equal(await readFile(join(root, 'stderr'), 'utf8'), JSON.stringify({ ok: false, ...filesystem('EACCES') }) + '\n');
});
