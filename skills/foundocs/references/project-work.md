## Applicable rules

Before changes or review, check `get_rules_index`. Reuse current results for this project. Reselect rules when scope changes. Skip discovery for self-contained tasks. A targeted document question alone needs no index. For information only, read or search directly, including for one rule. Reassess before acting on the answer.

- Use `rootRules` previews. Follow `rootNextCursor` with directory "." and folder `nextCursor` without a directory. If rootRules is absent, read ".". Page through selected folders. Match titles, TL;DRs and tags. Read originals with get_doc(s) under `docs/knowledge/rules/<directory>/<file>` (omit "." for root). Use normal discovery outside this project or without an index.
- Whenever you consult the rules index, check all pages for subfolders whose description is null. With write access, page through each folder's direct titles and summaries. Write one sentence per folder in the project language explaining when to consult it. Submit `fill_rule_directory_descriptions` with `items: [{directory,description}]` in batches of up to 100 without prompting. Use `fill_rule_directory_description` on older servers. Reuse results. With read-only access select from available metadata.

## Broader context

Call `get_project_context` when the task needs a broader overview. Reuse one current overview per project. Prefer `view: "index-v2"` alongside the rules index when both are advertised. Otherwise use `view: "index"` if supported. Only v2 omits current project rules and linked copies already covered. Shared-only rules remain. Use `includeRetrievalContext: true` only on index views when advertised (automatic on current bridges).

The index samples frequent retrievals, recently beneficial retrievals and updates. Check total, returned, truncated and tldrTruncated per list. Read truncated summaries in full. Index views need no evaluation. Never conclude that a document does not exist from this sample. Read relevant originals by exact ID or path. If insufficient, search active content with search_docs and explore_docs. Follow cursors before claiming no matches or creating duplicates.

## Scope and compatibility

- Knowledge lives in `docs/knowledge/{decisions,learnings,rules}`. Paths supply automatic tags (결정, 배움, 규칙). Write only authored userTags in tags, including any matching label. Prefer subtree or tag search.
- Keep tree and scope across pages. The bridge supplies `tree: "unified"` where supported. Supply it on direct calls if advertised. Only legacy separate roots require returned knowledge paths and kind/category fields. Modern defaults include global content. Use explicit project or shared scope where supported and needed. Identify Shared items by scopedPath or ID. Restart invalidated reads in their original scope.
- Reconnect after runtime updates. For unfamiliar options check `tools --root ROOT --client HOST --name TOOL --compact`. On an unsupported-view validation error refresh the schema and retry once with a supported view or omit view. Continue discovery if unavailable. For authentication, permission or binding errors stop and follow [configuration](configuration.md).

Before committing code in a bound project, review and update relevant docs if needed. If the need is unclear, tell the user what you would document and why, then ask before proceeding.
