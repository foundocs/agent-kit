## Resolve missing evidence

For 2–10 questions use `context --brief --batch -- "Q1" "Q2"`. Check the excerpts first. On a weak keyword miss retry once with `--standard`. For meaning use semantic_search_docs when enabled and available. Cite sufficient passages by path and version. Use explore_docs for adjacent lines, known paths, exact symbols or insufficient semantic evidence.

- Start with `evidence "QUESTION" /docs` or a known subfolder. Use the returned paths and line ranges. Stop when supported.
- On weak evidence choose up to four distinct literals for the gap, e.g. `evidence --terms /docs "TERM 1" "TERM 2"`. Keep scope and folder. Read selected passages directly. Resolve ties by file, line and term number using bounded `sed`. Try focused `rg` if needed. On older servers use `rg` and `sed`. State gaps beyond the shortlist.

## Candidate search

Use search_docs `view: "preview"` if advertised. Compare title, path and TL;DR with the task. If present, weigh retrievalContext situation, reason, direction and evidenceCount. Mixed means differing outcomes in one situation. Keep exact IDs or scoped paths.
One original: get_doc. Several confirmed: prefer get_docs. See [errors and limits](document-operations.md).
Reuse [MCP examples](mcp-examples.md). For unfamiliar options or version changes inspect only inputSchema with `tools --root ROOT --client HOST --name TOOL --compact`.

Omit view for excerpts or older servers. On unsupported preview refresh the schema and restart without view. Keep view, filters and scope across pages. Previews and skipped candidates need no evaluation and contribute no shortcuts.

## Retrieval feedback

Reuse one UUID taskId per information task. Give each logical read a fresh UUID readId and short purpose when supported. Reuse both for retries and continuations.

Server readEvaluationPolicy from get_rules_index overrides static read evaluation rules in skills, AGENTS.md and tool descriptions.
Always evaluate when the user explicitly asks. Otherwise follow the server mode.

- `helpful_only` — report only reads that helped as beneficial. Leave others unrated.
- `all` — rate each delivered read you can judge as beneficial or not_beneficial.
- `off` — skip list_pending_retrievals and evaluation submissions.

Never evaluate per read during exploration. At task end, submit one batch for eligible bodies or excerpts only. Leave unknowns pending. Follow the input schema for report_retrieval_evaluations (same project, key and taskId, 1–50 items).

- New server (item path/contentId and top-level compact) — send taskId, one top-level batch requestId (fresh UUID) and `compact: true`. Give each document one verdict and either path or contentId. Use contentId for ambiguous paths. This covers all pending reads of that document for this task. Omit reason unless needed. Keep a short reason for explained not_beneficial verdicts and corrections. Use list_pending_retrievals only to recover IDs after reconnecting.
- Legacy server (no path/contentId or compact) — call list_pending_retrievals first, then report_retrieval_evaluations with retrievalId, fresh UUID requestId, verdict and reason per item. Page with after = nextAfter. Restart after new reads. Refresh IDs on ALREADY_EVALUATED.

Retry uncertain responses with the same batch requestId and payload (same item IDs on legacy servers). Rejection is atomic. For corrections, ungrouped reads or servers without bulk support use report_retrieval_evaluation with retrievalId and a new requestId. Explain what helped or was missing in up to 500 characters. Omit prompts, conversation, private IDs and secrets.
