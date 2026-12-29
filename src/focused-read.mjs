import { randomUUID } from 'node:crypto';
import { withinBudget } from '../dist/brief-budget.mjs';

// Unqualified file paths must not turn into searches across similarly
// named files in referenced projects. The server still authorizes each call.
function fileScope(path) {
  return path.startsWith('shared/') ? 'shared' : path.startsWith('projects/') ? 'references' : 'project';
}

// A read is opt-in and uses the same authenticated explorer as a search.
// A path is a data argument. Never pass user text through as a command.
export async function focusedRead(question, taskId, read, receipts) {
  const message = text => ({ taskId, readText: taskId + ' ' + text });
  const continuation = /^more ([a-f0-9]{12})$/.exec(question);
  const page = continuation && receipts?.page(continuation[1]);
  if (continuation && !page) return message('Unknown continuation. Search again.');
  if (page) question = page.question;
  const unquoted = question.replace(/^read "([^"]+)"@/, 'read $1@');
  const spec = /^read ((?:docs|shared\/docs|projects\/[^/]+\/docs)\/[^\x00-\x1f"\\]+\.md)@([1-9]\d{0,8}):([1-9]\d{0,5})(?:-([1-9]\d{0,5}))?$/.exec(unquoted);
  if (!spec) {
    if (/^read "?(?:docs|shared\/docs|projects)\/.*\.md["]?@/u.test(question))
      return message('Invalid path or range (1–80 lines).');
    return;
  }
  const [, path, version, line, last = line] = spec;
  const lo = Number(line), hi = Number(last);
  if (hi < lo || hi - lo >= 80 || path.split('/').some(s => !s || s === '.' || s === '..'))
    return message('Invalid path or range (1–80 lines).');
  const expected = receipts?.get(path, version);
  if (expected === undefined && receipts?.atCapacity?.())
    return message('Source limit reached. Start a new search session.');
  if (expected === null) return message('Ambiguous source identity. Start a new search session.');
  if (!expected || (page && expected !== page.expected))
    return message('Missing source identity. Search again in this session.');
  const answer = await read('explore_docs', {
    versionToken: expected,
    experimental: true,
    scope: fileScope(path),
    command: 'sed -n ' + lo + ',' + hi + 'p ' + JSON.stringify('/' + path),
    ...(page?.cursor ? { cursor: page.cursor } : {}),
    maxChars: 4096,
  });
  const data = answer.structuredContent?.data;
  const source = data?.sources?.length === 1 && data.sources[0];
  if (answer.isError || !answer.structuredContent?.ok || !source ||
      (source.scopedPath ?? source.path?.replace(/^\//, '')) !== path ||
      typeof data.output !== 'string')
    return message('Source unavailable. Search again.');
  if (source.versionToken !== expected || String(versionOf(source)) !== version) return message('Version changed. Search again.');
  if (!data.output) return message('No text in range.');
  const rows = data.output.split(/\r\n?|\n/);
  if (rows.at(-1) === '') rows.pop();
  const label = JSON.stringify(path) + '@' + version + ':';
  // Page only within a single long row. No body is retained, and every
  // continuation uses a new authorized request pinned to the original file.
  const skip = page?.skip ?? 0;
  const points = Array.from(rows[0] ?? '');
  const continuedRow = data.complete === false && !/[\r\n]/.test(data.output);
  if (page || continuedRow ||
      !withinBudget(taskId + ' ' + label + lo + '-' + lo + ' [partial] ' + JSON.stringify(rows[0]))) {
    // A row exactly maxChars long can leave only the final line break.
    if (page?.cursor && !skip && !points.length && /^[\r\n]/.test(data.output))
      return message(label + lo + ' [partial] ""');
    if (skip >= points.length) return message('No text in range.');
    const token = randomUUID().replaceAll('-', '').slice(0, 12);
    let count = points.length - skip;
    while (count) {
      const end = skip + count;
      const more = end < points.length || (continuedRow && data.nextCursor);
      const header = label + lo + ' [partial] ' + (more ? '[more ' + token + '] ' : '');
      const text = header + JSON.stringify(points.slice(skip, end).join(''));
      if (withinBudget(taskId + ' ' + text)) {
        if (more) receipts.save(token, {
          question, expected,
          cursor: end < points.length ? page?.cursor : data.nextCursor,
          skip: end < points.length ? end : 0,
        });
        return message(text);
      }
      count = Math.floor(count * 0.8);
    }
    return message('Range too large.');
  }
  let result, text = '';
  for (let i = 0; i < rows.length; i++) {
    const next = text + (i ? '\n' : '') + rows[i];
    const partial = !data.complete || i + 1 < rows.length;
    const header = label + lo + '-' + (lo + i) + (partial ? ' [partial]' : '');
    if (!withinBudget(taskId + ' ' + header + ' ' + JSON.stringify(next))) break;
    text = next;
    result = header + ' ' + JSON.stringify(text);
  }
  return message(result ?? 'Range too large.');
}

function versionOf(source) {
  return source.version ?? source.versionToken?.match(/:(\d+)"?$/)?.[1];
}

// Store immutable source identities, never text, tokens for authentication or
// query results. Search and range access reauthorize on every call.
export class SourceVersions {
  #binding;
  #tokens = new Map();
  #pages = new Map();
  bind(workspace, project) {
    const binding = JSON.stringify([workspace, project]);
    if (this.#binding !== binding) {
      this.#tokens.clear();
      this.#pages.clear();
    }
    this.#binding = binding;
    const key = (path, version) => JSON.stringify([path, String(version)]);
    return {
      atCapacity: () => this.#binding === binding && this.#tokens.size >= 256,
      page: id => this.#binding === binding && this.#pages.get(id),
      save: (id, page) => {
        if (this.#binding !== binding) return;
        this.#pages.set(id, page);
        if (this.#pages.size > 32) this.#pages.delete(this.#pages.keys().next().value);
      },
      get: (path, version) => this.#binding === binding && this.#tokens.get(key(path, version)),
      remember: (path, version, token) => {
        if (this.#binding !== binding || typeof token !== 'string') return;
        const k = key(path, version);
        if (this.#tokens.has(k) && this.#tokens.get(k) !== token) token = null;
        // Do not evict a previously cited identity or a conflict marker.
        // Another file at the same path can start again at version one.
        if (!this.#tokens.has(k) && this.#tokens.size >= 256) return;
        this.#tokens.set(k, token);
      },
    };
  }
}

// Fresh file-scoped search for distant evidence. It never asserts that the
// caller's old version is current. Use the pinned read for adjacent lines.
export async function focusedFind(question, taskId, read, receipts) {
  const match = /^find "?((?:docs|shared\/docs|projects\/[^/]+\/docs)\/[^\x00-\x1f"\\]+?\.md)"? (.{1,180})$/u.exec(question);
  if (!match) return;
  const [, path, term] = match;
  const result = text => ({ taskId, readText: taskId + ' ' + text });
  if (!term.trim() || path.split('/').some(p => !p || p === '.' || p === '..'))
    return result('Invalid path or term.');
  const response = await read('explore_docs', {
    experimental: true,
    scope: fileScope(path),
    command: 'rg -inF -- ' + JSON.stringify(term) + ' ' + JSON.stringify('/' + path),
    maxChars: 8000,
  });
  const data = response.structuredContent?.data;
  if (response.isError || !response.structuredContent?.ok || typeof data?.output !== 'string')
    return result('Search unavailable.');
  if (!data.output) return result(data.complete ? 'No matching lines.' : 'Incomplete search.');
  const source = data.sources?.length === 1 && data.sources[0];
  if (!source || (source.scopedPath ?? source.path?.replace(/^\//, '')) !== path || !source.versionToken)
    return result('Ambiguous source. Use a qualified path.');
  const version = Number(versionOf(source));
  if (!Number.isSafeInteger(version) || version < 1) return result('Unversioned source.');
  receipts.remember(path, version, source.versionToken);
  const label = JSON.stringify(path) + '@' + version;
  const prefix = '/' + path + ':';
  let output = '', clipped = !data.complete;
  for (const row of data.output.split('\n')) {
    if (!row) continue;
    if (!row.startsWith(prefix)) return result('Unrecognized match.');
    const line = /^([1-9]\d*):(.*)$/u.exec(row.slice(prefix.length));
    if (!line) { clipped = true; break; }
    const at = line[2].toLowerCase().indexOf(term.toLowerCase());
    if (at < 0) { clipped = true; break; }
    const left = Math.max(0, at - 95);
    const excerpt = line[2].slice(left, at + term.length + 125).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, '');
    const next = output + (output ? '\n  ' : label) + ':' + line[1] + ' ' + JSON.stringify(excerpt);
    if (!withinBudget(taskId + ' ' + next + '\n[partial]')) { clipped = true; break; }
    output = next;
  }
  return result(output ? output + (clipped ? '\n[partial]' : '') : 'Incomplete search.');
}
