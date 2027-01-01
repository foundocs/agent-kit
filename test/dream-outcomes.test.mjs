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
    assert.equal(new Set(sections).size, 5);
    for (const file of sections) assert.ok(files.get(refs + file), file);
    assert.ok(encode(entry).length < 4000);
    assert.match(entry, /graphTruncated, linkedOmitted, moreMatches/);
    assert.match(entry, /Do not split an atomic decision/);
    assert.match(files.get(refs + 'dream-archive.md'), /withGuide and withoutGuide/);
    assert.match(files.get(refs + 'dream-archive.md'), /specific proposal in the current chat/);
  }
});
