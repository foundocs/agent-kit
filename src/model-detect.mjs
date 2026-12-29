// Detects the AI model of the calling agent from the host runtime, never from the client name.
// Each supported host exposes its session/thread ID to shell commands it runs:
//   Codex:       CODEX_THREAD_ID  -> $CODEX_HOME/sessions/**/rollout-*-<thread>.jsonl, last turn_context.payload.model
//   Claude Code: CLAUDE_CODE_SESSION_ID -> $CLAUDE_CONFIG_DIR/projects/*/<session>.jsonl, last assistant message.model
//   Grok CLI:    GROK_SESSION_ID  -> $GROK_HOME/sessions/*/<session>/summary.json, current_model_id
// Anything else (Gemini CLI, Antigravity, Cursor, remote MCP, plain API) yields no model.
import { open, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const idPattern = /^[A-Za-z0-9][A-Za-z0-9-]{7,63}$/;
const modelPattern = /^[\p{L}\p{N}][\p{L}\p{N}._:+/@-]*(?: [\p{L}\p{N}._:+/@-]+)*$/u;
const maxReadBytes = 64 * 1024 * 1024;

export function validModelName(value) {
  if (typeof value !== 'string') return undefined;
  const model = value.trim().normalize('NFC');
  if (!model || [...model].length > 100 || !modelPattern.test(model)) return undefined;
  return model;
}

async function readTailLines(path) {
  const info = await stat(path);
  if (!info.isFile()) return [];
  const handle = await open(path, 'r');
  try {
    const length = Math.min(info.size, maxReadBytes);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, info.size - length);
    return buffer.toString('utf8').split('\n');
  } finally { await handle.close(); }
}

async function findFile(dir, matches, depth, directories = false) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return undefined; }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if ((directories ? entry.isDirectory() : entry.isFile()) && matches(entry.name)) return path;
    if (entry.isDirectory() && depth > 0) {
      const found = await findFile(path, matches, depth - 1, directories);
      if (found) return found;
    }
  }
  return undefined;
}

async function codexModel(threadId, env) {
  const home = env.CODEX_HOME || join(homedir(), '.codex');
  const suffix = `-${threadId}.jsonl`;
  let path;
  for (const dir of ['sessions', 'archived_sessions']) {
    path = await findFile(join(home, dir), name => name.startsWith('rollout-') && name.endsWith(suffix), 4);
    if (path) break;
  }
  if (!path) return undefined;
  const lines = await readTailLines(path);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"turn_context"')) continue;
    try {
      const event = JSON.parse(lines[i]);
      if (event?.type === 'turn_context') return validModelName(event.payload?.model);
    } catch { /* partial line */ }
  }
  return undefined;
}

async function claudeModel(sessionId, env) {
  const home = env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  const path = await findFile(join(home, 'projects'), name => name === `${sessionId}.jsonl`, 1);
  if (!path) return undefined;
  const lines = await readTailLines(path);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"assistant"')) continue;
    try {
      const event = JSON.parse(lines[i]);
      if (event?.type !== 'assistant' || event.isSidechain) continue;
      const model = validModelName(event.message?.model);
      // Claude Code writes synthetic assistant messages (errors, notices) with a placeholder model.
      if (model && model !== 'synthetic') return model;
    } catch { /* partial line */ }
  }
  return undefined;
}

async function grokModel(sessionId, env) {
  const home = env.GROK_HOME || join(homedir(), '.grok');
  const path = await findFile(join(home, 'sessions'), name => name === sessionId, 2, true);
  if (!path) return undefined;
  const lines = await readTailLines(join(path, 'summary.json'));
  try { return validModelName(JSON.parse(lines.join('\n'))?.current_model_id); } catch { return undefined; }
}

/** Returns { model, source: 'runtime' } when the host runtime identifies the model, otherwise undefined. Never throws. */
export async function detectRuntimeModel(env = process.env) {
  try {
    const candidates = [
      [env.CODEX_THREAD_ID, codexModel],
      [env.CLAUDE_CODE_SESSION_ID, claudeModel],
      [env.GROK_SESSION_ID, grokModel],
    ].filter(([id]) => typeof id === 'string' && idPattern.test(id));
    // Two hosts at once (for example Claude Code launched inside Codex) is ambiguous.
    if (candidates.length !== 1) return undefined;
    const [[id, read]] = candidates;
    const model = await read(id, env);
    return model ? { model, source: 'runtime' } : undefined;
  } catch { return undefined; }
}
