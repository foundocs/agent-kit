// Sync common policy and workflow documents. Host setup, identity and secrets
// belong to the OAuth plugin and must never be copied from the npm installer.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const target = new URL('./plugins/foundocs/', import.meta.url);
const check = process.argv.includes('--check');
const read = path => readFileSync(new URL(path, target), 'utf8');
function output(path, text) {
  if (!check) return writeFileSync(new URL(path, target), text);
  if (read(path) !== text) throw Error('Run node build-plugin.mjs to refresh ' + path);
}
const json = (path, data) => output(path, JSON.stringify(data, null, 2) + '\n');
const { $schema, extensions, ...plugin } = JSON.parse(read('plugin.json'));
json('.claude-plugin/plugin.json', { ...plugin, privacyPolicyUrl: extensions['com.openai'].interface.privacyPolicyURL });
json('.codex-plugin/plugin.json', {
  ...plugin, skills: './skills/', mcpServers: './.mcp.json', interface: extensions['com.openai'].interface,
});

function sync(path, edit = text => text) {
  const text = readFileSync(new URL('skills/' + path, import.meta.url), 'utf8');
  output('skills/' + path, edit(text));
}
function doc(name, edit) {
  sync('foundocs/references/' + name + '.md', edit);
}

for (const name of ['document-operations', 'dreaming', 'dream-archive', 'dream-global', 'dream-moves',
  'dream-retrieval', 'global', 'recall', 'revisions']) doc(name);
doc('graph', text => text.replace('from the exact configuration named by the governing AGENTS.md',
  'from the confirmed [project binding](binding.md)'));
doc('documents', text => text.replace('run `call --overview`', 'call get_project_context')
  .replace('See the main skill for batch limits and older-server fallback.', 'See [batch limits](document-operations.md).'));
doc('project-work', text => text
  .replace('## Applicable rules', '## Applicable rules\n\nIf available, prefer `read_compact` with `project_id`, `tool:"get_rules_index"`, `args:{scope:"references"}` and one UUID `sessionId` per chat. Local rows use [directory,description] and [file,title,tldr,tags?]. References stay objects. Keep the stamp per project, scope and directory. Send it as `knownStamp` only while those complete rows and policies remain visible. After context loss or a switch, omit it. `unchanged` covers only the index. Always read required rule bodies. For other compact reads move only `project_id` outside `args`. Use qualified preview paths. Retain scope, tracking and paging. If unavailable use ordinary tools.')
  .replace('The bridge requests direct references when supported.', 'Request scope references when supported.')
  .replace(/Use `call --overview`[^\n]+/, 'Request get_project_context with view index-v3 when advertised. Otherwise use index-v2, index or summary. Reuse a current overview.')
  .replace(' (automatic on current bridges)', '')
  .replace('The bridge supplies `tree: "unified"` where supported. Supply it on direct calls if advertised.', 'Supply `tree: "unified"` where advertised.')
  .replace(/Check `tools [^`]+`/, 'Check the live tool input schema'));
doc('lookup', text => text
  .replace(/For 2–10 questions[^\n]*?For meaning/, 'Start with search_docs preview. For meaning')
  .replace('Start with `evidence', 'In explore_docs start with `evidence')
  .replace(/inspect only inputSchema with `tools [^`]+`/, 'inspect the corresponding live input schema'));
doc('mcp-examples', text => text
  .replace(/With the npm launcher [^\n]+?private stdin\. /, '')
  .replace('Reconnect MCP or use the project-pinned CLI', 'Reconnect MCP')
  .replace(/inspect only inputSchema from [^\n]+/, 'inspect the corresponding live input schema.'));
doc('attachments', text => text.slice(0, text.indexOf('## Excalidraw')) +
  '## Images and Excalidraw\n\nUse upload_image or upload_excalidraw with the selected project_id and only authorized content. For local paths, follow [local helpers](local-helpers.md). Insert the returned Markdown. An image URL is public even when the document is private. Explain that exposure before uploading. Excalidraw readers can retrieve scene JSON. Check for hidden private data and disclose the audience before sharing.\n');
doc('dream-models', text => text.replace(/3\. For automatic choices[\s\S]*?Apply fallbacks/,
  '3. Choose available models by role. Use lightweight extraction for quotes, general reasoning for document review and advanced reasoning for conflicting evidence or scope.\n\nApply fallbacks'));
doc('dream-conversations', text => text.replace(/Before scanning,[\s\S]*?The helper reads/,
  'Before scanning check [model selection](dream-models.md), policy, local availability and consent. If blocked, report unavailable or skipped coverage and continue the document review. Ask for explicit permission to review recent messages from this project in local Codex and Claude histories with the chosen lightweight reviewer. Offer documents only. Respect refusals. Never send raw history to Foundocs.\n\n' +
  'After consent, use [local helpers](local-helpers.md) for every dream-sessions command. Set conversationConsent:true, the actual host (codex or claude), projectId and initialSince on scan. Omit initialSince only when there is no completed run. Defer the scan if history cannot be verified.\n\nThe helper reads'));
sync('foundocs-capture-knowledge/references/writing-guide.md');
sync('foundocs-capture-knowledge/SKILL.md', text => text.replace('[Foundocs CLI]', '[Foundocs OAuth tools]'));
sync('foundocs-capture-episode/SKILL.md', text => text.replace('for the pinned CLI and input', 'for OAuth MCP input'));
sync('foundocs-capture-episode/references/story.md');
sync('foundocs-capture-episode/references/recovery.md', text => text.replaceAll('`episode record`', '`capture_episode`'));
sync('foundocs-capture-episode/references/capture.md', text =>
  '# Record a Foundocs episode\n\nCheck the [binding](../../foundocs/references/binding.md), recording policy and opt-outs. Use capture_episode over MCP. The optional [local helper](../../foundocs/references/local-helpers.md) prepares input without writing.\n\n' +
  text.slice(text.indexOf('Search matching episodes first.'))
    .replace('Send `{capture}` once via `episode record`.', 'Send the capture fields directly with project_id via capture_episode.')
    .replace('The CLI supplies project_id from the binding. ', ''));

// Relative POSIX paths, deterministic order and pristine bytes on all hosts.
const skills = new URL('skills/', target);
const files = readdirSync(skills, { recursive: true, withFileTypes: true }).map(entry => {
  if (entry.isDirectory()) return;
  if (!entry.isFile()) throw Error('Unexpected non-file: ' + entry.name);
  const path = (entry.parentPath.slice(fileURLToPath(target).length) + '/' + entry.name).replaceAll('\\', '/');
  if (!/^skills\/foundocs(?:-[a-z-]+)?\/(?:SKILL\.md|references\/[a-z-]+\.md|scripts\/[a-z-]+\.mjs)$/.test(path)) {
    throw Error('Unexpected plugin file: ' + path);
  }
  const bytes = readFileSync(new URL(path, target));
  return { path, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length };
}).filter(Boolean).sort((a,b) => a.path < b.path ? -1 : 1);
json('skills-manifest.json', { version: plugin.version, files });
