import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ruleView } from '../src/rule-view.mjs';

const rule = {file: 'review.md', title: 'Review', tldr: 'Check, then verify.\n| "quotes" 🔎'};
const directories = [{directory: 'ui', description: 'Use when designing 화면'}];
const result = {ok:true, data:{directories,rootRules:[rule],nextCursor:null,rootNextCursor:null}};
const args = {project_id:'project'};
const scope = {session:'chat', workspace:'workspace', client:'codex', root:'/checkout', storage:'/private'};
const view = ruleView(result, args, scope);
const known = {...scope,known:view.data.stamp};

test('keeps exact title, summary, description, filename and tags', () => {
  assert.deepEqual(view.data.directories, [['ui',directories[0].description]]);
  assert.deepEqual(view.data.rootRules, [[rule.file, rule.title, rule.tldr]]);
  const folder = {ok:true, data:{rules:[{...rule,tags:['검증','UI']}],nextCursor:null}};
  const selected = ruleView(folder, {...args,directory:'ui'},known);
  assert.deepEqual(selected.data.rules,[[rule.file,rule.title,rule.tldr,['검증','UI']]]);
  assert.notEqual(selected.data.stamp,known.known);
  assert.notEqual(ruleView(folder,{...args,directory:'web'},{...scope,known:selected.data.stamp}).data.stamp,selected.data.stamp);
});

test('reuse requires explicit prior stamp, identical session, binding, host and complete content', () => {
  assert.deepEqual(ruleView(result,args,known),{ok:true,data:{unchanged:true}});
  assert.equal(ruleView(result,args).data.stamp,undefined);
  assert.ok(ruleView(result,{project_id:'other'},known).data.rootRules);
  for (const key of Object.keys(scope)) {
    assert.ok(ruleView(result,args,{...known,[key]:'other'}).data.rootRules);
  }
  for (const key of Object.keys(rule)) {
    const changed = {...result.data,rootRules:[{...rule,[key]:'new'}]};
    assert.notEqual(ruleView({ok:true,data:changed},args,known).data.stamp,known.known);
  }
  const changed = {...result.data,directories:[{directory:'ui',description:'changed'}]};
  assert.deepEqual(ruleView({ok:true,data:changed},args,known).data.directories,[['ui','changed']]);
});

test('compact root and folder indexes retain server policies and invalidate reuse on any policy change', () => {
  const policies = {
    recordingPolicy: { level: 'custom', items: { decisions: 'on' }, guidance: 'Save decisions.' },
    dreamingPolicy: { effectiveConversationReview: 'skip', guidance: 'Skip review.' },
    readEvaluationPolicy: { mode: 'helpful_only', source: 'workspace', guidance: 'Rate useful reads.' },
  };
  for (const [data, query, field] of [
    [result.data, args, 'rootRules'],
    [{rules:[rule], nextCursor:null}, {...args, directory:'ui'}, 'rules'],
  ]) {
    const input = {ok:true, data:{...data, ...policies}};
    const first = ruleView(input, query, scope);
    assert.deepEqual(first.data[field], [[rule.file, rule.title, rule.tldr]]);
    assert.ok(first.data.stamp);
    const reuse = {...scope, known:first.data.stamp};
    assert.deepEqual(ruleView(input, query, reuse), {ok:true, data:{unchanged:true}});
    for (const key of Object.keys(policies)) {
      assert.deepEqual(first.data[key], policies[key]);
      assert.deepEqual(ruleView(input, query).data[key], policies[key]);
      const changed = structuredClone(input);
      if (key === 'recordingPolicy') changed.data[key].items.decisions = 'off';
      else changed.data[key].guidance += ' Updated.';
      const next = ruleView(changed, query, reuse);
      assert.notEqual(next.data.stamp, first.data.stamp);
      assert.deepEqual(next.data[key], changed.data[key]);
      delete changed.data[key];
      assert.ok(ruleView(changed, query, reuse).data[field]);
    }
  }
});

test('errors, new fields, cursors, incomplete descriptions and legacy shapes remain verbatim', () => {
  for (const input of [{ok:false,error:{code:'DENIED'}}, {ok:true,data:{directories}}, null,
    ...[{rootNextCursor:'a'}, {nextCursor:'b'}, {more:true},
      {recordingPolicy:null}, {readEvaluationPolicy:[]}, {dreamingPolicy:'invalid'},
      {directories:[{directory:'test',description:null}]},
      {rootRules:[{...rule,unknown:'new metadata'}]}, {rootRules:[null]}]
      .map(extra=>({ok:true,data:{...result.data,...extra}}))]) {
    assert.equal(ruleView(input,args,known),input);
  }
  assert.equal(ruleView(result,{...args,cursor:'last'},known),result);
  const page={ok:true,data:{rules:[rule],nextCursor:'c'}};
  assert.equal(ruleView(page,{...args,directory:'ui'},known),page);
});

test('same-name local and reference rules retain distinct sources and invalidate reuse on removal or rename', () => {
  const projectSlug = 'style';
  const remote = { ...rule, projectSlug, scopedPath: 'projects/style/docs/knowledge/rules/review.md' };
  const directory = { ...directories[0], projectSlug };
  const index = { ok: true, data: { ...result.data, directories: [...directories, directory], rootRules: [rule, remote] } };
  const first = ruleView(index, args, known);
  assert.deepEqual(first.data.rootRules, [[rule.file, rule.title, rule.tldr], remote]);
  assert.deepEqual(first.data.directories, [['ui', directories[0].description], directory]);
  assert.match(first.data.stamp, /^.{20}$/);
  const reuse = { ...scope, known: first.data.stamp };
  assert.deepEqual(ruleView(index, args, reuse), { ok: true, data: { unchanged: true } });
  assert.deepEqual(ruleView(result, args, reuse), view);
  assert.notEqual(ruleView(result, { ...args, scope: 'project' }, known).data.stamp, view.data.stamp);
  const folder = { ok: true, data: { rules: [rule, { ...remote, tags: ['Review'] }], nextCursor: null } };
  const query = { ...args, scope: 'references', directory: '.' };
  const selected = ruleView(folder, query, scope);
  assert.deepEqual(selected.data.rules, [[rule.file, rule.title, rule.tldr], { ...remote, tags: ['Review'] }]);
  Object.assign(folder.data.rules[1], { projectSlug: 'renamed', scopedPath: 'projects/renamed/docs/knowledge/rules/review.md' });
  const renamed = ruleView(folder, query, { ...scope, known: selected.data.stamp });
  assert.equal(renamed.data.rules[1].scopedPath, 'projects/renamed/docs/knowledge/rules/review.md');
  assert.notEqual(renamed.data.stamp, selected.data.stamp);
  directory.description = null;
  assert.deepEqual(ruleView(index, args, reuse), index);
});

test('stamps remain usable as standalone CLI option values', () => {
  for (let i = 0; i < 256; i++) {
    const { stamp } = ruleView(result, args, {...scope, session: String(i)}).data;
    assert.match(stamp, /^[a-zA-Z0-9_.][a-zA-Z0-9_-]{19}$/);
  }
});
