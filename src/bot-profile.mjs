import { createInterface } from 'node:readline/promises';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, realpath, rename, unlink, writeFile, lstat } from 'node:fs/promises';
import { isClient } from './skill-assets.mjs';
import { homedir } from 'node:os';
import { join, relative, isAbsolute, dirname, sep } from 'node:path';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const photos = ['Claude', 'Codex', 'Gemini', 'Grok Bot', 'Duet', 'Dots', 'Muse', 'Pickle', 'Aveltar'];
const tools = new Set(['create_doc', 'update_doc', 'delete_doc', 'move_docs', 'undo_content_move', 'set_content_status',
  'capture_episode', 'mutate_discussion', 'mutate_shared_content', 'dream_memory', 'report_retrieval_evaluations', 'report_retrieval_evaluation']);

export const botTool = {
  name: 'bot_profile',
  description: 'Manage personal bots for this folder and host. Skip configured onboarding only. For a switch call suggest with purpose switch and reliable runtime host. Ask in the conversation language even when configured. Offer the suggestion, existing profiles or a custom name. Wait for a choice before use by ID or create with useNow:true. Clear for explicit own-name requests. Pass asBot on a single write. Delete only on explicit request.',
  inputSchema: { type: 'object', additionalProperties: false, required: ['project_id', 'action'], properties: {
    project_id: { type: 'string', format: 'uuid' }, action: { type: 'string', enum: ['list', 'suggest', 'create', 'update', 'delete', 'use', 'clear'] },
    id: { type: 'string', format: 'uuid' }, name: { type: 'string', minLength: 1, maxLength: 40 },
    language: { type: 'string', enum: ['en', 'ko'] },
    purpose: { type: 'string', enum: ['switch'], description: 'Only for suggest after an explicit switch request. Show choices without changing the default.' },
    host: { type: 'string', description: 'Actual runtime for suggest or create, e.g. Claude, Claude Code, ChatGPT, Cursor, Antigravity. Omit if unsure; the gemini client then defaults to Gemini. Pass Antigravity only when reliably known. Never infer from keys or installed software.' },
    image: { type: 'string', enum: photos }, useNow: { type: 'boolean' },
  } },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
};
export function botTools(available) {
  return [...available.map(t => !tools.has(t.name) ? t : { ...t, inputSchema: { ...t.inputSchema, properties: {
    ...t.inputSchema.properties, asBot: { type: 'string', description: 'Use your bot name or ID only for this operation.' },
  } } }), botTool];
}

const inside = (parent, path) => {
  const rel = relative(parent, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
};
async function preference(root, key, value) {
  const dir = join(homedir(), '.config', 'foundocs', 'bots');
  const path = join(dir, key + '.json');
  // Do not create any configuration in the checkout, including via symlinks.
  const canonical = await realpath(root);
  for (let parent = dir; ; parent = dirname(parent)) {
    const git = await lstat(join(parent, '.git')).catch(e => {
      if (e.code !== 'ENOENT') throw e;
    });
    if (git) throw Error('Refusing to store a private selection in a Git checkout.');
    if (parent === dirname(parent)) break;
  }
  for (const part of [homedir(), join(homedir(), '.config'), dirname(dir), dir]) {
    if (inside(canonical, part)) throw Error('Private settings would be inside the project.');
    try {
      if ((await lstat(part)).isSymbolicLink()) throw Error('Private settings require a regular directory.');
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      if (value === undefined) return {};
      await mkdir(part, { mode: 0o700, recursive: true });
    }
    if (inside(canonical, await realpath(part))) throw Error('Private settings would be inside the project.');
  }
  const file = await lstat(path).catch(e => { if (e.code !== 'ENOENT') throw e; });
  if (file && !file.isFile()) throw Error('Private settings require a regular file.');
  if (value === undefined) {
    if (!file) return {};
    const { id, mode, promptedAt } = JSON.parse(await readFile(path, 'utf8'));
    return {
      id: typeof id === 'string' && uuid.test(id) ? id : undefined,
      mode: ['bot', 'human', 'keep'].includes(mode) ? mode : undefined,
      promptedAt: typeof promptedAt === 'string' ? promptedAt : undefined,
    };
  }
  const tmp = path + '.' + randomUUID();
  await writeFile(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
  try { await rename(tmp, path); } finally { await unlink(tmp).catch(() => {}); }
  return value.id;
}

export function supportsBots(scope, client) {
  return isClient(client) && /^[a-f0-9]{64}$/.test(scope);
}
const find = (list, id, name) => list.find(p => id ? p.id === id : typeof name === 'string' && p.name.normalize('NFC').toLowerCase() === name.trim().normalize('NFC').toLowerCase());

export function interactive() {
  return !!process.stdin.isTTY && !!process.stdout.isTTY && !['true', '1'].includes(process.env.CI);
}

async function question(message) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const controller = new AbortController();
  rl.once('close', () => controller.abort());
  rl.once('SIGINT', () => controller.abort());
  try { return (await rl.question(message, { signal: controller.signal })).trim(); }
  finally { rl.close(); }
}

// Gemini CLI and Antigravity share an installation. Use Gemini unless the caller reports Antigravity.
const installed = { codex: 'Codex', claude: 'Claude Code', gemini: 'Gemini', 'grok-bot': 'Grok' };
const hosts = new Map([
  ['codex', 'Codex'], ['codex app', 'Codex'], ['codex cli', 'Codex'],
  ['claude', 'Claude'], ['claude desktop', 'Claude'], ['claude chat', 'Claude'],
  ['claude code', 'Claude Code'], ['chatgpt', 'ChatGPT'], ['gemini', 'Gemini'], ['gemini cli', 'Gemini'],
  ['antigravity', 'Antigravity'], ['cursor', 'Cursor'], ['grok', 'Grok'], ['grok bot', 'Grok'], ['grok-bot', 'Grok'],
]);
function clientLabel(client, host) {
  if (host === undefined) return installed[client] ?? 'Agent';
  return hosts.get(String(host).trim().toLowerCase()) ?? 'Agent';
}
function clientImage(label) {
  if (label === 'Claude Code') return 'Claude';
  if (label === 'Grok') return 'Grok Bot';
  return photos.includes(label) ? label : 'Aveltar';
}

const nameQuestion = (name, ko) => ko ? `'${name}'로 할까요?` : `Would you like to use '${name}'?`;

function suggest({ profiles, displayName }, label, ko) {
  if (typeof displayName !== 'string' || /[\p{Cc}\p{Cf}]/u.test(displayName)) return null;
  const suffix = (ko ? '의 ' : "'s ") + label;
  let prefix = '';
  // The server's 40-unit limit counts UTF-16. Keep each grapheme intact.
  for (const { segment } of new Intl.Segmenter().segment(displayName.trim().normalize('NFC'))) {
    if (prefix.length + segment.length + suffix.length > 40) break;
    prefix += segment;
  }
  if (!prefix) return null;
  const candidate = prefix.trimEnd() + suffix;
  const existing = find(profiles, null, candidate);
  const name = existing?.name ?? candidate;
  return { name, image: clientImage(label), existingId: existing?.id ?? null,
    question: existing
      ? (ko ? "같은 이름의 봇 프로필이 이미 있어요. 기존 봇 '" + name + "'로 할까요?" : "A bot profile with this name already exists. Would you like to use the existing bot '" + name + "'?")
      : nameQuestion(name, ko) };
}

async function profilesFor({ root, client, scope, projectId, url, credential }) {
  const folder = await realpath(root).catch(() => root);
  const key = createHash('sha256').update(JSON.stringify([url.origin, scope, projectId, folder, client])).digest('hex');
  const manage = async (command) => {
    const result = await fetch(new URL('/api/projects/' + projectId + '/bot-profiles', url), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { Authorization: 'Bearer ' + await credential(), 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    });
    if (command.includeDisplayName && [400, 422].includes(result.status)) return manage({ action: 'list' });
    if (command.action === 'create' && result.status === 409) {
      const { profiles } = await manage({ action: 'list' });
      const existing = find(profiles, null, command.name);
      if (existing) return { profiles, existing };
    }
    if (!result.ok) throw Error('Profile request failed.');
    const { profiles, displayName, language } = await result.json();
    if (!Array.isArray(profiles) || profiles.some(p => typeof p?.id !== 'string' || !uuid.test(p.id) || typeof p.name !== 'string')) {
      throw Error('Invalid personal bot list.');
    }
    return { profiles, displayName, language };
  };
  const read = () => preference(root, key);
  const save = (mode, id) => {
    if (mode === 'bot' && !uuid.test(id)) throw Error('Invalid bot ID.');
    return preference(root, key, { mode, id, promptedAt: new Date().toISOString() });
  };
  return { read, save, manage };
}

const configured = state => Boolean(state.id || state.mode || state.promptedAt);
const visible = name => name.replace(/\p{C}/gu, '');

// Serialize terminal access and recheck the scope after any earlier prompt.
let pending = Promise.resolve();
function promptOnce(store, client, setupMode = false) {
  const operation = pending.then(async () => {
    const state = await store.read();
    if (configured(state)) return state.id;
    const label = clientLabel(client);
    const list = await store.manage({ action: 'list', includeDisplayName: true });
    const locale = ['ko', 'en'].includes(list.language) ? list.language
      : process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale;
    const ko = /^ko(?:[-_.]|$)/i.test(locale);
    const suggestion = suggest(list, label, ko);
    const options = list.profiles.map(p => ({ name: p.name, id: p.id }));
    if (suggestion && !suggestion.existingId) options.push({ name: suggestion.name });
    const menu = options.map((p, i) => `${i + 2}. ${p.id ? (ko ? '기존 봇' : 'Existing bot') : (ko ? '새 봇' : 'New bot')} (${visible(p.name)})`);
    const title = suggestion?.question ?? (ko ? '어떤 이름으로 기록할까요?' : 'What name would you like to use?');
    const keep = String(options.length + 3);
    let choice = await question([
      '[' + client + '] ' + title, ko ? '1. 본인 이름' : '1. My own name', ...menu,
      String(options.length + 2) + '. ' + (ko ? '다른 봇 이름 입력' : 'Enter another bot name'),
      ...(!setupMode ? [keep + '. ' + (ko ? '현재 설정 유지 (다시 묻지 않음)' : 'Keep current attribution (do not ask again)')] : []),
      ...(suggestion ? [ko ? '추천한 프로필을 쓰려면 예 또는 yes를 입력하세요.' : 'Enter yes to use the suggested profile.'] : []),
      '> ',
    ].join('\n'));
    if (!setupMode && choice === keep) return store.save('keep');
    if (suggestion && /^(y|yes|예|네)$/i.test(choice)) {
      if (suggestion.existingId) return store.save('bot', suggestion.existingId);
      choice = String(options.length + 1);
    }
    if (choice === '1') return store.save('human');
    const custom = choice === String(options.length + 2);
    const option = options[Number(choice) - 2];
    if (!/^[1-9]\d*$/.test(choice) || (!option && !custom)) throw Error('No author selected.');
    if (option?.id) return store.save('bot', option.id);
    const name = custom ? (await question(ko ? '봇 이름: ' : 'Bot name: ')).normalize('NFC') : option.name;
    if (!name || name.length > 40 || /[\p{Cc}\p{Cf}]/u.test(name)) throw Error('Invalid bot name.');
    const confirm = async text => {
      const answer = await question(text + (ko ? ' [예/N] ' : ' [y/N] '));
      if (!/^(y|yes|예|네)$/i.test(answer)) throw Error('No author selected.');
    };
    const useExisting = async profile => {
      const shown = visible(profile.name);
      await confirm(ko ? `기존 봇 '${shown}'로 할까요?` : `Would you like to use the existing bot '${shown}'?`);
      return store.save('bot', profile.id);
    };
    const match = find(list.profiles, null, name);
    if (match) return useExisting(match);
    if (custom) await confirm(nameQuestion(name, ko));
    const image = clientImage(label);
    const result = await store.manage({ action: 'create', name, image: image === 'Aveltar' ? randomUUID() : image });
    if (result.existing) return useExisting(result.existing);
    const bot = find(result.profiles, null, name);
    if (!bot) throw Error('Could not confirm the new profile.');
    return store.save('bot', bot.id);
  });
  pending = operation.catch(() => {});
  return operation;
}

export async function onboardBots(options) {
  if (!interactive() || !options.root || !supportsBots(options.scope, options.client)) return false;
  await promptOnce(await profilesFor(options), options.client, true);
  return true;
}

export async function withBots(params, options) {
  const { root, client, scope, projectId, send } = options;
  const args = params.arguments;
  const reply = body => ({ structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }], isError: !body.ok });
  const fail = message => reply({ ok: false, error: { code: 'BOT_PROFILE_ERROR', message } });
  if (!args || args.project_id !== projectId || !root || !supportsBots(scope, client)) {
    if (args?.asBot !== undefined) return fail('Cannot verify the requested personal bot. The operation was not sent.');
    return send(params);
  }
  const store = await profilesFor(options);
  const { manage } = store;
  let id;
  if (params.name === botTool.name) {
    try {
      const state = await store.read();
      id = state.id;
      const { action, name, image } = args;
      if (!botTool.inputSchema.properties.action.enum.includes(action) || (image && !photos.includes(image))) return fail('Check action or image.');
      if (args.purpose !== undefined && (args.purpose !== 'switch' || action !== 'suggest')) {
        return fail('Use purpose switch only with suggest.');
      }
      if (action === 'suggest') {
        const switching = args.purpose === 'switch';
        const saved = configured(state);
        if (saved && !switching) return reply({ ok: true, data: { configured: true } });
        const list = await manage({ action: 'list', includeDisplayName: true });
        const label = clientLabel(client, args.host);
        const suggestion = switching && label === 'Agent' ? null : suggest(list, label, args.language === 'ko');
        return reply({ ok: true, data: { configured: saved, profiles: list.profiles, suggestion,
          ...(switching && { defaultProfile: list.profiles.find(p => p.id === id) ?? null }),
        } });
      }
      let { profiles } = await manage({ action: 'list' });
      let selected = find(profiles, args.id, name);
      if (action === 'create') {
        const conflict = existing => reply({ ok: false, error: { code: 'BOT_PROFILE_EXISTS',
          message: 'Offer this existing profile before using its ID.', existing } });
        const existing = find(profiles, null, name);
        if (existing) return conflict(existing);
        const photo = image ?? photos.find(p => p.toLowerCase() === name?.toLowerCase()) ?? clientImage(clientLabel(client, args.host));
        const result = await manage({ action, name, image: photo === 'Aveltar' ? randomUUID() : photo });
        if (result.existing) return conflict(result.existing);
        profiles = result.profiles;
        selected = find(profiles, null, name);
      }
      if (action === 'update' || action === 'delete') {
        if (!uuid.test(args.id) || !selected) return fail('List your bots and provide the exact ID.');
        ({ profiles } = await manage(action === 'delete' ? { action, id: selected.id } : {
          action, id: selected.id, name: name ?? selected.name, image: image === 'Aveltar' ? randomUUID() : image ?? selected.image,
        }));
      }
      if (action === 'use' || (action === 'create' && args.useNow === true)) {
        if (!selected) return fail('No matching personal bot. Check the name or ID.');
        id = await store.save('bot', selected.id);
      } else if (action === 'clear' || (action === 'delete' && args.id === id)) {
        id = await store.save('human');
      }
      return reply({ ok: true, data: { profiles, client, defaultProfile: profiles.find(p => p.id === id) ?? null } });
    } catch { return fail('Check your personal bots and local settings. List before retrying a change.'); }
  }
  const { asBot, ...rest } = args;
  if (asBot !== undefined) {
    if (!tools.has(params.name)) return fail('This operation does not accept asBot.');
    const { profiles } = await manage({ action: 'list' });
    const selected = profiles.find(p => p.id === asBot) ?? find(profiles, null, asBot);
    if (!selected) return fail('No matching personal bot. The operation was not sent.');
    id = selected.id;
  } else if (tools.has(params.name) && interactive()) {
    try { id = await promptOnce(store, client); }
    catch { return fail('Could not confirm the author. Check bot_profile and local settings. The operation was not sent.'); }
  } else {
    // Missing or unsafe preferences must never block unattended operations.
    id = (await store.read().catch(() => ({}))).id;
  }
  if (!id) return send(params);
  return send({ ...params, arguments: rest, _meta: { ...params._meta, 'io.foundocs/bot': { id, fallback: asBot === undefined } } });
}
