import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode } from 'gpt-tokenizer/encoding/o200k_base';
import { clientSkillRoots, skillAssets } from '../src/skill-assets.mjs';

for (const preview of [false, true]) test('Dreaming references resolve for every installed layout, preview=' + preview, () => {
  for (const [client, prefix] of Object.entries(clientSkillRoots)) {
    const refs = prefix + '/skills/foundocs/references/';
    const files = new Map(skillAssets(client, preview).map(({ name, content }) => [name, content]));
    const entry = files.get(refs + 'dreaming.md');
    const sections = [...entry.matchAll(/\]\((dream-[a-z]+\.md)\)/g)].map(m => m[1]);
    assert.equal(new Set(sections).size, 6);
    for (const file of sections) assert.ok(files.get(refs + file), file);
    assert.ok(encode(entry).length < 4000);
    assert.match(entry, /graphTruncated, linkedOmitted, moreMatches/);
    assert.match(entry, /Do not split an atomic decision/);
    assert.match(entry, /read scope and limits.*even without retrievalContext.*Page all frozen targets/);
    assert.match(entry, /Reuse get_dream history.*prior failures, pending and rejected changes/);
    assert.match(entry, /Reuse a checked pair from either direction.*Search only for gaps/);
    const retrieval = files.get(refs + 'dream-retrieval.md').replaceAll('`', '');
    assert.match(retrieval, /dreamingPolicy.guidance.*taskId: "dream:<runId>".*including resume.*evaluation reports.*readEvaluationPolicy.*Older servers/);
    assert.match(retrieval, /selection.relatedTotalLimit - selection.reasonCounts.related.*including resume.*each document once.*partial body reads/);
    assert.match(retrieval, /never limits frozen target pages.*evaluation evidence pages.*retrieval context pages/);
    assert.match(retrieval, /Avoid loading the entire project, unrelated run inventories or all prior proposals/);
    assert.match(retrieval, /if get_dream advertises historyContentId.*nextCursor.*Older servers.*restricted history/);
    assert.match(retrieval, /only changed situations.*retains unrelated lines/);
    const conversations = files.get(refs + 'dream-conversations.md');
    assert.match(conversations, /Stop at that boundary.*Reuse these history pages/);
    assert.match(conversations, /review each segment independently.*Never combine claims or evidence.*Without segment numbers/);
    const report = entry.split('## Saved report')[1].split('## Final response')[0].replaceAll('`', '');
    assert.match(report, /user's language.*Always send summary.*only when the live dream_memory .*finish.*input schema advertises that field/);
    assert.match(report, /Omit unsupported fields on older servers.*Reuse existing reads and receipts/);
    assert.match(report, /title \(one line, at most 80 UTF-16 code units\).*main subject/);
    assert.match(report, /tldr \(one line, at most 180 UTF-16 code units\).*one or two sentences.*repeating the title.*excerpts.*individual changes/);
    assert.match(report, /summary opens with the conclusion.*short Markdown headings and bullets.*confirmed changes.*decisions awaiting review.*count lists/);
    const archive = files.get(refs + 'dream-archive.md').replaceAll('`', '');
    assert.match(archive, /withGuide and withoutGuide/);
    assert.match(archive, /specific proposal in the current chat/);
    assert.match(archive, /changed evidence.*lasting value.*replacement passage.*active exceptions.*only missing evidence or changed versions/);
    assert.match(archive, /each sufficiently supported item.*one recoverable archive-only review_candidate/);
    assert.match(archive, /finish schema advertises archiveDecisions.*contentId, disposition, reason, changeId\?.*archive_candidate.*outside the retrieval shortlist.*1–500 UTF-16/);
    assert.match(archive, /propose requires the matching saved archive proposal's changeId.*changes\[\].id.*candidateId/);
    assert.match(archive, /Omit changeId for retain and defer/);
  }
});
