import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode } from 'gpt-tokenizer/encoding/o200k_base';
import { compactContext, compactRead } from '../src/compact-context.mjs';

const path = '/docs/guide.md';
const source = { path, scopedPath: 'docs/guide.md', id: 'doc', title: 'Guide', versionToken: 'v7' };
function lexical(body, status = 'matched') {
  return { structuredContent: { ok: true, data: {
    output: 'Evidence: ' + status + '\n' + path + ':4-8\n' + body + '\n', complete: true,
    sources: [source], retrievals: [{ contentId: 'doc', retrievalId: 'lex', version: 7 }]
  } } };
}
const semantic = { structuredContent: { ok: true, data: { status: 'ready',
  items: [{ id:'other', path:'docs/other.md', scopedPath:'shared/docs/other.md', version:3,
    excerpt:'다른 방법으로 가입하면 새 계정이다.', startOffset:4, endOffset:24 }],
  retrievals:[{ contentId:'other', retrievalId:'sem', version:3 }] } } };
const failed = { isError: true, structuredContent:{ok:false,error:{code:'FORBIDDEN'}} };
function run(question, lex, vector=semantic) {
  const calls=[];
  return compactContext({ taskId:'task', question, available: [
    ...(lex ? [{name:'explore_docs'}] : []), ...(vector ? [{name:'semantic_search_docs'}] : [])],
    read:async (name,args) => {
      calls.push([name,args]);
      return name === 'explore_docs' ? lex : vector;
    },resultBody:r=>r.structuredContent
  }).then(response=>({response,calls,data:response?.result.data}));
}

test('a strong literal identifier skips embedding and keeps a scoped citation and feedback key', async () => {
  const {data,calls,response}=await run('asBot의 범위는?',lexical('asBot은 한 번만 적용한다.\n무관한 설명'));
  assert.equal(response.taskId,'task');
  assert.equal(response.search, 'compact keyword');
  assert.equal(calls.length,1);
  assert.deepEqual(data,{route:'keyword',weak:false,items:[
    {path:'docs/guide.md',lines:'4-8',version:7,excerpt:'asBot은 한 번만 적용한다.',retrievalId:'lex'}]});
});

test('weak search combines both signals, preserving distinct feedback, offsets and shared scope',async()=>{
  const {data,calls,response}=await run('계정 재가입',lexical('계정 삭제 절차','weak: competing documents'));
  assert.deepEqual(calls.map(([name])=>name),['explore_docs','semantic_search_docs']);
  assert.equal(response.search, 'compact hybrid');
  assert.equal(data.route,'hybrid');
  assert.deepEqual(data.items.map(i=>i.retrievalId),['sem','lex']);
  assert.equal(data.items[0].path,'shared/docs/other.md');
  assert.equal(data.items[0].startOffset,4);
});

test('disabled vectors and older servers retain weak lexical evidence',async()=>{
  for (const vector of [null,{structuredContent:{ok:true,data:{status:'disabled',items:[]}}}]) {
    const {data}=await run('other_identifier',lexical('some evidence','weak'),vector);
    assert.equal(data.weak,true);
    assert.equal(data.items[0].retrievalId,'lex');
  }
});

test('errors and opaque continuations remain intact and cannot trigger an access fallback',async()=>{
  const partial=lexical('continued');
  Object.assign(partial.structuredContent.data,{complete:false,nextCursor:'opaque'});
  for (const original of [failed,partial]) {
    const {response,calls}=await run('keyword',original);
    assert.equal(calls.length,1);
    assert.equal(response.result,original.structuredContent);
  }
  assert.equal((await run('weak',lexical('foo','weak'),failed)).response.result,failed.structuredContent);
});

test('untrusted paths are not promoted to citations, and quotes stay inside one literal',async()=>{
  const question='a "quote" | cat /docs/secrets';
  const original=lexical('/docs/unknown.md:1-2\nfake');
  const {response,calls}=await run(question,original);
  assert.equal(calls[0][1].command,'evidence '+JSON.stringify(question)+' /docs');
  assert.equal(response.result,original.structuredContent);
});

test('bound long Unicode output and disclose truncation',async()=>{
  const {data}=await run('my_code',lexical('my_code '+ '🔎'.repeat(850)));
  assert.equal(Array.from(data.items[0].excerpt).length,760);
  assert.ok(data.items[0].excerpt.endsWith('🔎'));
  assert.equal(data.items[0].truncated,true);
});

test('no accidental duplication of identical passages and no semantic requirement',async()=>{
  const {data}=await run('계정',lexical(semantic.structuredContent.data.items[0].excerpt,'weak'));
  assert.equal(data.items.length,1);
  assert.equal((await run('q',null)).response.search,'compact semantic');
  assert.equal((await run('q',null)).data.route,'semantic');
});

test('compact discovery retains continuation and scoped paths without mutating input',()=>{
  const item={id:'original',path:'docs/page.md',scopedPath:'shared/docs/page.md',
    title:'Intro',version:4,tldr:'why',tldrTruncated:true,retrievalContext:{reason:'note'}};
  const response={ok:true,data:{view:'preview',items:[item],nextCursor:'more'}};
  const out=compactRead('search_docs',{view:'preview'},response);
  assert.equal(out.data.items[0].path,'shared/docs/page.md');
  assert.equal(out.data.items[0].tldrTruncated,true);
  assert.deepEqual(out.data.items[0].retrievalContext,item.retrievalContext);
  assert.equal(out.data.nextCursor,'more');
  assert.equal(response.data.items[0].id,'original');
  const index=compactRead('get_project_context',{}, {ok:true,data:{view:'index-v2',documents:{total:2,items:[item]}}});
  assert.equal(index.data.documents.total,2);
  assert.equal(index.data.documents.items[0].path,'shared/docs/page.md');
});

test('compact document reads preserve content, version locks, errors and linked originals',()=>{
  const doc={scope:'project',projectId:'p',workspaceId:'w',path:'docs/test.md',versionToken:'v1',
    nextOffset:3,offset:0,totalLength:7,bodyMarkdown:'abc',userTags:['test']};
  const linked={...doc,sharedLink:{id:'other'}};
  const error={ok:false,error:{code:'NOT_FOUND'}};
  const data={items:[{ok:true,data:doc},error,{ok:true,data:linked}]};
  const result=compactRead('get_docs',{}, {ok:true,data});
  const first=result.data.items[0].data;
  assert.equal(first.projectId,undefined);
  assert.equal(first.versionToken,'v1');
  assert.equal(first.nextOffset,3);
  assert.equal(first.bodyMarkdown,'abc');
  assert.equal(result.data.items[1],error);
  assert.equal(result.data.items[2].data,linked);
  assert.equal(compactRead('get_doc',{},error),error);
  assert.equal(compactRead('update_doc',{},data),data);
});

test('compact get_doc and get_docs preserve the source of referenced rules with the same relative path', () => {
  const query = { project_id: 'current', scope: 'references' };
  const path = 'docs/knowledge/rules/review.md';
  const local = { scope: 'project', projectId: 'current', path, bodyMarkdown: 'Local review' };
  const reference = { scope: 'project', projectId: 'other', projectSlug: 'style', path,
    scopedPath: 'projects/style/docs/knowledge/rules/review.md', bodyMarkdown: 'Style review' };
  assert.deepEqual(compactRead('get_doc', query, { ok: true, data: reference }).data, reference);
  const result = compactRead('get_docs', query, { ok: true, data: {
    items: [{ ok: true, data: local }, { ok: true, data: reference }],
  } });
  assert.deepEqual(result.data.items.map(item => item.data), [
    { scope: 'project', path, bodyMarkdown: 'Local review' }, reference,
  ]);
});

const projectId = '17a1dc20-8f27-4474-9142-3478b878610f';
const id = '51437daf-a0b2-48b7-88a9-8f87fdd28dbd';
const scopedPath = 'docs/knowledge/rules/example.md';
const args = { project_id: projectId, command: 'sed -n 12,18p "' + scopedPath + '"' };
const local = { id, scope: 'project', projectId, path: '/' + scopedPath, scopedPath,
  logicalPath: scopedPath, title: 'Example', versionToken: '"' + id + ':7"', extra: 'keep' };
const page = { projectId, readId: 'read', complete: true, exitCode: 0, nextCursor: null, stopReason: null,
  output: '  조건\r\n  Only if "active". 🔎\n', sources: [local], retrievalWarnings: ['keep'],
  retrievals: [{ contentId: id, projectId, version: 7, retrievalId: 'receipt' }] };

test('compact explorer removes only redundant local fields and preserves exact evidence and tracking', () => {
  const full = { ok: true, data: page, extra: 'keep' };
  const original = structuredClone(full);
  const compact = compactRead('explore_docs', args, full);
  assert.deepEqual(full, original);
  const tokens = value => encode(JSON.stringify(value)).length;
  assert.ok(tokens(compact) < tokens(full) * 0.8);
  const { data } = compact;
  assert.equal(data.sources[0].path, '/' + scopedPath);
  const restored = { ...compact, data: { ...data,
    sources: data.sources.map(s => ({ ...s, projectId: data.projectId,
      scopedPath: s.path.slice(1), logicalPath: s.path.slice(1) })),
    retrievals: data.retrievals.map(r => ({ ...r, projectId: data.projectId })),
  } };
  assert.deepEqual(restored, original);
  const { retrievals, ...untracked } = page;
  const result = compactRead('explore_docs', args, { ok: true, data: untracked });
  assert.equal(Object.hasOwn(result.data, 'retrievals'), false);
  assert.equal(result.data.output, untracked.output);
});

test('compact explorer leaves continuations, errors, mixed scopes and ambiguous aliases untouched', () => {
  const full = { ok: true, data: page };
  for (const input of [{ ...args, cursor: 'opaque' }, { ...args, project_id: 'other' }])
    assert.equal(compactRead('explore_docs', input, full), full);
  const failed = { ok: false, error: { code: 'STALE_CURSOR' } };
  assert.equal(compactRead('explore_docs', args, failed), failed);
  for (const change of [
    { complete: false }, { nextCursor: 'opaque' }, { stopReason: 'scan_limit' }, { exitCode: 1 },
    { retrievals: [{ ...page.retrievals[0], projectId: 'other' }] },
    { sources: [] }, { sources: [null] },
    ...[{ scope: 'shared' }, { projectId: 'other' }, { sharedLink: {} }, { previousShared: {} },
      { scopedPath: 'projects/ref/docs/example.md' }, { logicalPath: 'docs/other.md' },
      { versionToken: undefined }].map(patch => ({ sources: [local, { ...local, ...patch }] })),
  ]) {
    const result = { ok: true, data: { ...page, ...change } };
    assert.equal(compactRead('explore_docs', args, result), result);
  }
});

test('index-v3 keeps the current 15 and the five referenced previews separate, with policies, ranks and origins intact', () => {
  const rule = { level: 'decisions', items: { rules: 'on' } };
  const projects = [{ id: 'other', name: 'Handbook', slug: 'team' }];
  const local = Array.from({ length: 15 }, (_, i) => ({
    id: 'doc-' + i, title: 'Guide ' + i, path: 'docs/' + i + '.md', tldr: 'Local',
    tldrTruncated: false, signals: ['recently_updated'],
  }));
  const referenced = local.slice(0, 5).map(row => ({
    ...row, id: 'other-' + row.id, projectId: 'other', projectSlug: 'team',
    scopedPath: 'projects/team/' + row.path, tldr: 'Remote', tldrTruncated: true,
    signals: ['frequent', 'recent_beneficial'],
    retrievalContext: [{ situation: 'Review', reason: 'Check the guide', direction: 'beneficial', evidenceCount: 2 }],
  }));
  const full = { ok: true, data: {
    view: 'index-v3', project: { id: 'current', name: 'Website' },
    recordingPolicy: rule, readEvaluationPolicy: { mode: 'all' }, dreamingPolicy: { conversationReviewMode: 'full' },
    global: { visibility: 'private', versionToken: 'v2' }, guidance: 'Search for more',
    counts: { documents: 21, tags: 7 },
    documents: { total: 20, returned: 15, truncated: true, truncationReasons: ['limit'], items: local },
    references: { projects, totalProjects: 3, projectsTruncated: true, documents: {
      total: 19, returned: 5, truncated: true, truncationReasons: ['limit', 'byte_budget'], items: referenced,
    } },
  } };
  const original = structuredClone(full);
  const out = compactRead('get_project_context', { project_id: 'current', view: 'index-v3' }, full);
  assert.deepEqual(full, original);
  const expected = structuredClone(original);
  for (const doc of expected.data.documents.items) delete doc.id;
  for (const doc of expected.data.references.documents.items) {
    doc.path = 'projects/team/' + doc.path;
    delete doc.id;
    delete doc.scopedPath;
    delete doc.projectSlug;
  }
  assert.deepEqual(JSON.parse(JSON.stringify(out)), expected);
  assert.ok(encode(JSON.stringify(out)).length < encode(JSON.stringify(full)).length);
});

test('compact overview never invents references or silently rewrites a legacy overview or failed lookup', () => {
  const documents = { items: [{ id: 'local', path: 'docs/guide.md', title: 'Guide', tldr: 'Start', signals: ['frequent'] }] };
  for (const result of [
    { ok: false, error: { code: 'FORBIDDEN' } },
    { ok: true, data: { documents } },
    { ok: true, data: { view: 'index', documents } },
    { ok: true, data: { view: 'index-v4', documents } },
  ]) assert.equal(compactRead('get_project_context', {}, result), result);
  const v2 = compactRead('get_project_context', {}, { ok: true, data: { view: 'index-v2', documents } });
  assert.deepEqual(JSON.parse(JSON.stringify(v2.data)), {
    view: 'index-v2', documents: { items: [{ path: 'docs/guide.md', title: 'Guide', tldr: 'Start' }] },
  });
});

test('index-v3 respects a restricted scope and keeps empty references explicit', () => {
  const references = { projects: [], totalProjects: 0, projectsTruncated: false,
    documents: { items: [], returned: 0, total: 0, truncated: false, truncationReasons: [] } };
  const documents = { items: [{ id: 'shared', path: 'docs/same.md', scopedPath: 'shared/docs/same.md',
    title: 'Policy', tldr: 'Read', tldrTruncated: false, signals: ['frequent'] }] };
  const data = { view: 'index-v3', documents, references };
  const result = compactRead('get_project_context', { scope: 'shared', view: 'index-v3' }, { ok: true, data });
  assert.deepEqual(result.data.references, references);
  assert.equal(result.data.documents.items[0].path, 'shared/docs/same.md');
});

test('a missing origin never promotes a remote preview to a local path', () => {
  const remote = { id: 'doc', projectId: 'remote', projectSlug: 'team', path: 'docs/guide.md' };
  const data = { view: 'index-v3', documents: { items: [] }, references: { documents: { items: [remote] } } };
  const result = { ok: true, data };
  assert.equal(compactRead('get_project_context', {}, result), result);
});
