// Build a separate portable directory-review ZIP. Never edit an installed copy.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('.', import.meta.url));
for (const script of ['build-plugin-helpers.mjs', 'build-plugin.mjs']) {
  execFileSync(process.execPath, [script, '--check'], { cwd: root, stdio: 'inherit' });
}
const dest = join(root, 'plugin-dist');
mkdirSync(dest, { recursive: true });
const stage = mkdtempSync(join(dest, 'plugin-stage-'));
const source = join(root, 'plugins', 'foundocs');
const read = path => JSON.parse(readFileSync(join(source, path), 'utf8'));
const { version, files } = read('skills-manifest.json');
const archive = join(dest, 'foundocs-' + version + '.zip');
try {
  // Codex CLI loads only the transport fields. Supply the directory's required
  // auth metadata solely in this review package.
  const mcp = read('mcp.json');
  const server = mcp.mcpServers.foundocs;
  const { origin } = new URL(server.url);
  server.extensions = {
    'com.openai': {
      auth: {
        type: 'oauth', authorizationUrl: origin + '/oauth/authorize', tokenUrl: origin + '/oauth/token',
        client: { mode: 'cimd' }, baseScopes: ['mcp:read', 'mcp:write'],
      },
    },
  };
  writeFileSync(join(stage, 'mcp.json'), JSON.stringify(mcp, null, 2) + '\n');
  const include = ['plugin.json', 'assets/icon.png', ...files.map(file => file.path)];
  for (const path of include) {
    mkdirSync(dirname(join(stage, path)), { recursive: true });
    copyFileSync(join(source, path), join(stage, path));
  }
  include.push('mcp.json');
  rmSync(archive, { force: true });
  execFileSync('zip', ['-Xq', archive, ...include], { cwd: stage });
  const listed = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(listed.sort(), include.sort());
  for (const path of include) {
    assert.deepEqual(execFileSync('unzip', ['-p', archive, path]), readFileSync(join(stage, path)));
  }
  console.log(archive);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
