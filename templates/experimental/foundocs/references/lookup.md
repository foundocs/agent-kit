# Resolve missing evidence

Keep pinned question. Check excerpts despite weak rank. Batch gaps once: two focused searches or adjacent sed/get_docs (600 chars/side, versionToken for nonzero offsets). Weak keyword miss: retry --standard once with same question/root/client. Never retry denials. Try semantic_search_docs if enabled and unused. Cite path@version or lines. :summary=metadata.

explore_docs: `evidence "QUESTION" /docs` or a subfolder. For gaps pick up to four literals: `evidence --terms /docs "TERM 1" "TERM 2"`. Resolve ties via bounded sed. Older servers use rg and sed. State gaps beyond shortlists.

search_docs view: "preview". Compare title/path/TL;DR, retrievalContext situation/reason (mixed means differing outcomes). Keep exact IDs or scoped paths. Omit view for excerpts or older servers. Unsupported preview: refresh schema, restart without view. Keep view/scope/filters/folder across pages.
One original: get_doc. Several confirmed: prefer get_docs. See [errors and limits](document-operations.md).
Reuse [MCP examples](mcp-examples.md). For unfamiliar options or version changes inspect only inputSchema, never full specs.

# Retrieval feedback

Reuse taskId or create UUID per task. Fresh UUID readId and purpose per read if supported. Reuse for retries/pages.

Server readEvaluationPolicy from get_rules_index overrides static read evaluation rules in skills, AGENTS.md and tool descriptions.
Always evaluate when the user explicitly asks. Otherwise follow the server mode.

- `helpful_only` — report only reads that helped as beneficial. Leave others unrated.
- `all` — rate each delivered read you can judge as beneficial or not_beneficial.
- `off` — skip list_pending_retrievals and evaluation submissions.

Never evaluate per read during exploration. At task end, submit one batch for eligible bodies or excerpts only. Leave unknowns pending. Follow the input schema for report_retrieval_evaluations (same project, key and taskId, 1–50 items).

- New server (item path/contentId and top-level compact): send taskId, one top-level batch requestId (fresh UUID) and `compact: true`. Give each document one verdict and either path or contentId. Omit reason unless needed. Keep a short reason for explained not_beneficial verdicts and corrections. Use list_pending_retrievals only to recover IDs after reconnecting.
- Legacy server (no path/contentId or compact): call list_pending_retrievals first, then report_retrieval_evaluations with retrievalId, fresh UUID requestId, verdict and reason per item. Page with after = nextAfter. Restart after new reads. Refresh IDs on ALREADY_EVALUATED.

Retry uncertain responses with the same batch requestId and payload (same item IDs on legacy servers). Rejection is atomic. For corrections or servers without bulk support use report_retrieval_evaluation with retrievalId and a new requestId. Limit reasons to 500 characters. Omit prompts, private IDs and secrets.
