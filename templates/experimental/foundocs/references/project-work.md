## Applicable rules

Before changes or review, check `get_rules_index`. Skip discovery for self-contained tasks. A targeted document question alone needs no index. For information only read or search directly. Reuse current results. Recheck before acting or when references change.

- The bridge requests direct references when supported. Keep the bound project_id and scope across pages. Match titles, summaries and tags. Read local rules under docs/knowledge/rules/<directory>/<file>, omitting ".". Read rules carrying projectSlug by exact scopedPath with `scope: "references"`, even for identical filenames.
- Follow rootNextCursor with directory "." and nextCursor without a directory. If rootRules is absent read ".". Page through each selected directory across projects.
- Whenever you consult the rules index, inspect all subfolders whose description is null. Never fill reference descriptions. With write access fill local descriptions. Use local rules to describe when to consult it in one sentence in the project language. Submit `fill_rule_directory_descriptions` with `items: [{directory,description}]` in batches of up to 100 without prompting. Older servers use `fill_rule_directory_description`.

## Broader context

Use `call --overview` for `get_project_context` when the task needs a broader overview. Reuse a current result. The CLI prefers index-v3, then index-v2, then index. If none is supported, omit view for summary. Choose advertised views explicitly on MCP.

With index-v3, default or all scope adds `references.projects` and `references.documents` (up to 5 total across direct references) separately from the v2 index. Check totalProjects and projectsTruncated. Explicit project/shared scope returns empty references. Read the exact scopedPath (compact path) via get_doc(s) with `scope: "references"` and the bound project_id. Check rules separately via get_rules_index.

Check total, returned, truncated and tldrTruncated per list. Index views sample frequent and recently beneficial retrievals and updates. Index views need no evaluation. Never conclude that a document does not exist from this sample. Search active content via search_docs and explore_docs and follow cursors before creating duplicates.

Keep tree and scope across pages. The bridge supplies tree: "unified" where supported. Specify it on direct calls if advertised. Restart invalidated cursors. Identify Shared items by scopedPath or ID. For legacy paths, tags or writes see [documents](documents.md). Inspect schemas via `tools --root ROOT --client HOST --name TOOL --compact`. On an unsupported-view validation error refresh schemas and retry once with a supported view or omit view. For auth, access or binding errors stop and follow [configuration](configuration.md).

Before committing code in a bound project, review and update relevant docs if needed. If the need is unclear, tell the user what you would document and why, then ask.
