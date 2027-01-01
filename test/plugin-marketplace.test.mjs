import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const plugin = new URL('plugins/foundocs/', root);
const json = (path, base = plugin) => JSON.parse(readFileSync(new URL(path, base), 'utf8'));
const skills = ['foundocs', 'foundocs-capture-episode', 'foundocs-capture-knowledge', 'foundocs-initial-import'];

test('both catalogs resolve the same Foundocs release and expose only the production MCP server', () => {
  const catalog = json('.agents/plugins/marketplace.json', root);
  const claude = json('.claude-plugin/marketplace.json', root);
  for (const market of [catalog, claude]) {
    assert.equal(market.name, 'foundocs');
    const entry = market.plugins.find(item => item.name === 'foundocs');
    const path = market === claude ? entry.source : entry.source.path;
    assert.equal(new URL(path + '/', root).href, plugin.href);
  }
  const codex = json('.codex-plugin/plugin.json');
  assert.equal(codex.skills, './skills/');
  assert.equal(codex.mcpServers, './.mcp.json');
  for (const file of ['.codex-plugin/plugin.json', '.claude-plugin/plugin.json', 'plugin.json']) {
    const manifest = json(file);
    assert.equal(manifest.name, 'foundocs');
    assert.equal(manifest.version, json('skills-manifest.json').version);
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    assert.equal(manifest.apps, undefined);
  }
  for (const [file, type] of [['.mcp.json', 'http'], ['mcp.json', 'streamable-http']]) {
    assert.deepEqual(json(file).mcpServers, { foundocs: { type, url: 'https://api.foundocs.com/mcp' } });
  }
  const ui = json('plugin.json').extensions['com.openai'].interface;
  assert.ok(ui.shortDescription.length <= 30);
  assert.deepEqual(codex.interface, ui);
  for (const file of [ui.logo, ui.composerIcon]) {
    const png = readFileSync(new URL(file, plugin));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
    assert.ok(png.readUInt32BE(16) >= 256);
  }
});

test('the skills release is complete, internally linked and usable without installer templates', () => {
  execFileSync(process.execPath, ['build-plugin.mjs', '--check'], { cwd: fileURLToPath(root) });
  const { files } = json('skills-manifest.json');
  const inventory = new Set(files.map(f => f.path));
  assert.deepEqual([...inventory].filter(p => p.endsWith('SKILL.md')).sort(), skills.map(name => 'skills/' + name + '/SKILL.md').sort());
  for (const { path, sha256, bytes } of files) {
    const file = new URL(path, plugin);
    const content = readFileSync(file);
    assert.equal(content.length, bytes);
    assert.equal(createHash('sha256').update(content).digest('hex'), sha256);
    if (!path.endsWith('.md')) continue;
    const text = content.toString('utf8');
    assert.doesNotMatch(text, /\{\{CLI_VERSION\}\}|SETUP\/bin\/foundocs|upload_local_image|upload_local_excalidraw/);
    if (path.endsWith('/SKILL.md')) {
      const [, name] = text.match(/^---\nname: ([^\n]+)\ndescription: [^\n]+\n---\n/) ?? [];
      assert.equal(name, path.split('/')[1]);
    }
    for (const [, link] of text.matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)) {
      const target = new URL(link, file);
      assert.ok(target.href.startsWith(plugin.href) && inventory.has(target.href.slice(plugin.href.length)), path + ' -> ' + link);
      assert.ok(statSync(target).isFile());
    }
  }
});
