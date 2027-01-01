// Optional, dependency-free companion to the OAuth MCP connection.
// Credentials always stay in the host. Read private inputs from stdin.
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { candidateRows, dreamSessions, readLocalImage } from './shared.mjs';

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const ticketEndpoint = 'https://api.foundocs.com/api/plugin-upload';
const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', excalidraw: 'application/json' };

async function binding(root, projectId) {
  if (!uuid.test(projectId)) throw Error('Invalid project');
  const file = await open(join(root, 'foundocs.json'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 65536) throw Error('Invalid binding');
    const config = JSON.parse(await file.readFile('utf8'));
    if (config.project_id !== projectId) throw Error('Binding changed');
    return config;
  } finally { await file.close(); }
}

async function upload(root, input, send) {
  const { projectId, filePath, kind, url } = input;
  if (!['image', 'excalidraw'].includes(kind) || typeof url !== 'string' || !url.startsWith(ticketEndpoint + '#')) throw Error('Invalid upload');
  const ticket = url.slice(ticketEndpoint.length + 1);
  if (!/^[a-zA-Z0-9_-]{43}$/.test(ticket)) throw Error('Invalid ticket');
  const { bytes, extension } = await readLocalImage({ root, args: { filePath }, scene: kind === 'excalidraw' });
  if (!bytes || !mime[extension]) throw Error('Invalid file');
  await binding(root, projectId);
  const response = await send(ticketEndpoint, { method: 'POST', redirect: 'error', credentials: 'omit',
    headers: { Authorization: 'Bearer ' + ticket, 'Content-Type': mime[extension],
      'X-Foundocs-Project-Id': projectId, 'X-Foundocs-Upload-Kind': kind },
    signal: AbortSignal.timeout(25000), body: bytes });
  if (!response.ok) throw Error('Upload failed');
  const { ok, data } = await response.json();
  const prefix = '/api/projects/' + projectId + '/scenes/';
  if (ok !== true || typeof data?.url !== 'string' || typeof data.markdown !== 'string' || data.markdown.includes(ticket) ||
    (kind === 'image' ? !/^https:\/\/foundocs\.velodyusercontents\.com\/images\/[0-9a-f]{64}\.(png|jpeg|gif|webp)$/.test(data.url)
      : !data.url.startsWith(prefix) || !/^[a-f0-9]{64}\.excalidraw$/.test(data.url.slice(prefix.length)))) throw Error('Invalid receipt');
  return { url: data.url, markdown: data.markdown };
}

export async function local(command, directory, input, send = fetch) {
  if (!isAbsolute(directory)) throw Error('Use an absolute root');
  const root = await realpath(directory);
  const config = await binding(root, input.projectId);
  if (command === 'upload') return upload(root, input, send);
  if (command === 'episode') {
    if (config.episodes?.enabled === false || process.env.FOUNDOCS_EPISODES === 'off') return { status: 'disabled' };
    const { capture } = input;
    if (!uuid.test(capture?.requestId) || (capture.project_id !== undefined && capture.project_id !== config.project_id) ||
      (capture.event && (!capture.event.sourceEventId || !capture.event.occurredAt))) throw Error('Invalid episode');
    return { tool: 'capture_episode', args: { ...capture, project_id: config.project_id } };
  }
  if (command === 'initial-import review' || command === 'initial-import prepare') {
    const rows = candidateRows(input, config);
    if (command === 'initial-import review') {
      return rows.map(({ args: { requestId, path, title, tldr }, source }) => ({ requestId, path, title, tldr, source }));
    }
    // Bind approval to the exact content of one reviewed destination.
    const selected = rows.find(row => row.args.requestId === input.approvedRequestId);
    if (!selected) throw Error('Changed or unreviewed destination');
    return { tool: 'create_doc', args: selected.args };
  }
  if (/^dream-sessions (scan|batch|submit|defer|page|ack)$/.test(command)) {
    const action = command.split(' ')[1];
    if (action === 'scan' && (!['codex', 'claude'].includes(input.host) || input.conversationConsent !== true)) throw Error('Consent required');
    const storage = join(await realpath(homedir()), '.local', 'share', 'foundocs', 'plugin');
    return dreamSessions(action, root, input, { storage });
  }
  throw Error('Unknown command');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const argv = process.argv.slice(2);
    if (![3, 4].includes(argv.length) || argv.at(-2) !== '--root') throw Error('Invalid arguments');
    const chunks = [];
    let bytes = 0;
    for await (const chunk of process.stdin) {
      bytes += chunk.length;
      if (bytes > 16 * 1024 * 1024) throw Error('Input exceeds 16 MiB');
      chunks.push(chunk);
    }
    const data = await local(argv.slice(0, -2).join(' '), argv.at(-1), JSON.parse(Buffer.concat(chunks).toString()));
    process.stdout.write(JSON.stringify(data) + '\n');
  } catch {
    process.stderr.write('Foundocs helper failed. Check the binding, consent, input, permissions and current ticket or scan. Do not print private data.\n');
    process.exitCode = 1;
  }
}
