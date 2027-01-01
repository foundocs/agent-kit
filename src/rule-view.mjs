import { createHash } from 'node:crypto';

// Only compact a complete, known schema. Preserve cursors, legacy roots,
// missing descriptions and new server fields verbatim for normal discovery.
const shape = (v, keys) => v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).every(k => keys.includes(k));
const text = v => typeof v === 'string' && v.trim() !== '';
const policyKeys = ['recordingPolicy', 'dreamingPolicy', 'readEvaluationPolicy'];
function isRule(row) {
  return shape(row, ['file', 'title', 'tldr', 'tags', 'projectSlug', 'scopedPath'])
    && [row.file, row.title, row.tldr].every(text)
    && ((row.projectSlug === undefined && row.scopedPath === undefined) ||
        (text(row.projectSlug) && text(row.scopedPath)))
    && (row.tags === undefined || (Array.isArray(row.tags) && row.tags.every(text)));
}
// Keep reference objects self-describing. A local file or directory can have
// exactly the same relative path, even in a single page of the rules index.
function compactRule(row) {
  if (row.projectSlug) return row;
  const { file, title, tldr, tags } = row;
  return tags === undefined ? [file, title, tldr] : [file, title, tldr, tags];
}

export function ruleView(result, args, scope = {}) {
  if (!shape(result, ['ok','data']) || result.ok !== true || args.cursor ||
      !shape(args, ['project_id','directory','scope']) || !text(args.project_id) ||
      ![undefined, 'project', 'references'].includes(args.scope)) return result;
  const data = result.data;
  let rows;
  if (args.directory !== undefined) {
    if (!text(args.directory) || !shape(data, ['rules','nextCursor',...policyKeys]) || data.nextCursor != null ||
        !Array.isArray(data.rules) || !data.rules.every(isRule)) return result;
    rows = {rules: data.rules.map(compactRule)};
  } else {
    if (!shape(data, ['directories','rootRules','nextCursor','rootNextCursor',...policyKeys]) ||
        data.nextCursor != null || data.rootNextCursor != null ||
        !Array.isArray(data.directories) || !Array.isArray(data.rootRules) ||
        !data.rootRules.every(isRule) || !data.directories.every(d =>
          shape(d, ['directory','description','projectSlug']) && text(d.directory) && text(d.description)
          && (d.projectSlug === undefined || text(d.projectSlug)))) return result;
    rows = {directories: data.directories.map(d => d.projectSlug ? d : [d.directory, d.description]),
      rootRules: data.rootRules.map(compactRule)};
  }
  // Keep policies intact and include them in the stamp, even when only a
  // nested setting changes. Omit --known-rules to recover the full view.
  for (const key of policyKeys) {
    if (!Object.hasOwn(data, key)) continue;
    const policy = data[key];
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) return result;
    rows[key] = policy;
  }
  if (!text(scope.session)) return {ok:true, data:rows};
  // The caller holds the prior rows and policies in this chat. Re-read the
  // server on every invocation. This token never validates a rule body.
  const stamp = createHash('sha256').update(JSON.stringify([
    'rule-view-v2', scope.session, scope.root, scope.workspace, scope.client, scope.storage,
    args.project_id, args.scope, args.directory, rows,
  ])).digest('base64url').slice(0, 20).replace(/^-/, '.');
  return scope.known === stamp ? {ok:true, data:{unchanged:true}} : {ok:true, data:{stamp,...rows}};
}
