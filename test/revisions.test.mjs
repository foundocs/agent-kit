import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientSkillRoots, skillAssets } from '../src/skill-assets.mjs';

for (const preview of [false, true]) {
  test('document, knowledge and Dreaming edits share revision guidance in ' + (preview ? 'experimental' : 'standard') + ' installs', () => {
    for (const [client, root] of Object.entries(clientSkillRoots)) {
      const assets = new Map(skillAssets(client, preview).map(a => [a.name, a.content]));
      const guide = name => assets.get(root + '/skills/foundocs/references/' + name + '.md');
      assert.match(assets.get(root + '/skills/foundocs/SKILL.md'), /documents.*for edits/);
      assert.match(guide('documents'), /revisions.md/);
      assert.match(assets.get(root + '/skills/foundocs-capture-knowledge/references/writing-guide.md'), /foundocs\/references\/revisions.md/);
      assert.match(guide('revisions'), /TL;DR.*examples.*scenarios.*HTML/);
      assert.match(guide('revisions'), /later date alone cannot settle/);
      assert.match(guide('revisions'), /ticketless invite that stays queued/);
      assert.match(guide('dreaming'), /within each frozen target and across.*revisions.md/);
      assert.match(guide('dreaming'), /Document conflict review.*review_candidate.*stages \[4\].*same-path update/);
      assert.match(guide('dreaming'), /older servers, HTML artifacts.*observation/);
    }
  });
}
