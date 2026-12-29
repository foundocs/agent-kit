import test from 'node:test'
import assert from 'node:assert/strict'
import { briefContext, rankedContext, renderBatch } from '../src/ranked-context.mjs'
const task = '7d986002-acf2-4a5a-8aca-d068c2888f73'
const path = 'docs/guide.md'
const row = {
  path,
  text: 'Delivery within 3 to 5 days.',
  startLine: 7,
  line: 7,
  endLine: 7,
  score: 3,
  expanded: true,
}
async function ask(n, token, hits = [row], expand = true) {
  return rankedContext({
    question: 'delivery times',
    taskId: task.slice(0, -1) + n,
    focused: true,
    expand,
    resultBody: () => ({ ok: false }),
    read: async (name, args) => {
      assert.equal(name, 'explore_docs')
      assert.equal(args.experimental, true)
      assert.equal(args.command.includes('--expand '), expand)
      return {
        structuredContent: {
          ok: true,
          data: {
            complete: true,
            sources: [{ path: '/' + path, scopedPath: path, id: 'guide', version: 7, versionToken: token }],
            output: 'Evidence: ranked matched\n' + hits.map((r) => JSON.stringify(r) + '\n').join(''),
          },
        },
      }
    },
  })
}
test('coalesce only identical visible spans in this single batch', async () => {
  const answers = await Promise.all([
    ask(1, 'private-one'),
    ask(2, 'private-one'),
    ask(3, 'private-two'),
    ask(4, 'private-one', [{ ...row, text: 'Different text.' }]),
    ask(5, undefined),
    ask(6, undefined),
  ])
  const out = renderBatch(answers)
  assert.equal(out.match(/Delivery within/g).length, 4)
  assert.equal(out.match(/same passage as result 1/g).length, 1)
  assert.match(out, /Different text/)
  assert.doesNotMatch(out + JSON.stringify(answers), /private-one|private-two/)
  assert.match(renderBatch(answers.slice(0, 1)), /Delivery within/)
})
test('when a source is skipped for budget the next source is named', async () => {
  const a = await ask(1, 'token', [{ ...row, text: 'long '.repeat(2000) }, row])
  assert.match(briefContext(a), /keyword weak/)
  assert.match(briefContext(a), /"docs\/guide.md"@7:7 "Delivery within/)
})
test('legacy focused rows keep their original presentation', async () => {
  const rows = [{ ...row, expanded: undefined }]
  assert.equal(briefContext(await ask(1, 'one', rows, true)), briefContext(await ask(1, 'one', rows, false)))
})
test('malformed ranges are never treated as trusted expanded rows', async () => {
  const invalid = await ask(1, 'one', [{ ...row, startLine: 9 }])
  assert.equal(invalid.result.ok, false)
  assert.doesNotMatch(briefContext(invalid), /Delivery within/)
})
