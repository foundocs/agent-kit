# Archive decisions

Submit one justified, recoverable archive proposal per item, including when an obsolete duplicate has no negative retrievals. Check live references and counteruses first, including recovery, audit and active exceptions. If important references remain unresolved or unique facts would be lost, retain it and record what is missing. Verify the complete current target and the independent source at their pinned versions.

When advertised, attach archiveBasis with kind and sourceId to one review_candidate, stages [6], one target and one archive mutation. Cite both in evidence. Use replaced for an explicit superseding source, absorbed when all unique conditions already exist in the cited canonical document. For model_test include model, task, withGuide and withoutGuide copied verbatim from cited comparative trial records for the same model, task, fixtures and success checks. Require distinct lines starting with PASS followed by a space or colon, equivalent passing results and check regressions. Never infer a test from model self-assessment or use a newer model alone. If evidence is insufficient, defer. Keep project-specific rules and facts. Older servers omit archiveBasis, preserving the same evidence in reason and impact.

State what default search loses, what remains, where the replacement lives and how to restore. After confirmed approval check default search exclusion, retained neighbors and direct access. Report any unresolved references. Do not perform a restore as a test on real data.

# Dreaming · archive

## Archive review and retrieval evidence

Use `get_archive_candidates` with `{project_id, runId}` from this run, then follow list `nextCursor` with the same filters. Candidates come only from the frozen targets. The window is the 168 hours ending at run start; at least four latest not_beneficial evaluations on distinct logical reads make a review candidate. Retries, chunks and multiple versions of the same key/readId/content count once. These counts never authorize automatic archival. A limit is an upper bound: UTF-8 response budgets can return fewer items or evidence records. Do not assume a fixed page size.

For every relevant candidate, read all `retrievals` by continuing with `{project_id, runId, contentId, evidenceOffset: nextEvidenceOffset, evidenceVersion}` until nextEvidenceOffset is null. Continue the list separately with nextCursor. On VERSION_CONFLICT after an evaluation correction, content edit, archival, deletion or leaving the candidate set, discard the old evidence snapshot and restart the candidate/evidence read from the beginning. Do not splice evidenceVersion snapshots together.

Read complete current bodies with get_doc/get_docs at versionToken. Compare counts.currentVersionNotBeneficial and counts.olderVersionNotBeneficial, task, reasons and beneficial uses. Four negatives cannot negate useful applications or justify repeating a fixed or rejected finding. Age and non-use alone never justify archive or importance reduction.

### Future reuse value

Assess every frozen item even with no candidates. Direct retirement evidence or concrete low future reuse value can justify review without ratings. A true one-time layout note can lack lasting utility. Cite exact passages and explain the project-specific limitation, plausible counteruses checked, uncertainty and reversible retrieval effect. Preserve rare incident context, current rules, audit history and unique constraints. Propose consolidation for mixed items. Retain if unsure. Never invent statistics or retirement.

Use archive-only review_candidate with {type:"archive",contentId}, current targets/versionTokens and contiguous current-body excerpts. Separately include retrievalEvidence:[{contentId,versionToken,retrievalId,evaluationId,currentContentReason}] only for actual delivered references with reasons still applicable today. Explain the saved archiveReview snapshot including counts, reasons, beneficial uses and exclusion impact. Ordinary documents support archival. Conversation recovery separately permits one ordinary project document creation or update.

## Specific human chat approval

Project-only archive proposals remain for review until the human approves in the UI or explicitly approves that specific proposal in the current chat. Global proposals, including archive and any archive affecting a linked original, require an authenticated human review session in the UI. A general Dreaming request, scheduled execution, old/quoted/stored conversation, ambiguous agreement, or model confidence is not approval. Do not explore past conversations or add recurring execution to obtain it. Analysis can finish while review is pending.

After that explicit approval, read the exact saved archive-only proposal with get_dream, including full detail/continuations and current revision/hash, then call `approve_archive_proposal` with `{project_id, runId, changeId, revision, hash, requestId, approval: {source: "human_chat", text: <short explicit approval sentence>}}`. Send only the approval sentence (at most 500 characters), never the full conversation. The key relays the human instruction; decisionActor records the actual AI key, not a verified human session. Other mutations or unresolved dependencies cannot be approved by this tool. Never use generic writes or either status tool to apply a Dreaming proposal. If unavailable, link the UI review instead.

Reuse the exact input/requestId after response loss; reconcile a stale revision, hash, body or retrieval snapshot by rereading and obtaining approval for the current specific proposal, never silently applying changed content. Read get_dream to confirm the saved applied status. UI approve/reject/defer/revert shares this state; preserve its conflict and undo rules. This exception does not authorize agent approval or reversion of other Dreaming changes.
