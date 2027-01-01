---
name: foundocs
description: Foundocs lookup and bot profiles
---

[Organize graph](references/graph.md)

Skip self-contained work unless requested or recording is due.

HOST = codex/claude/gemini (Antigravity)/grok-bot/generic. Quote absolute cliPath/SETUP. No variables/operators. PowerShell uses `&` bin/foundocs.ps1.

If top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for Foundocs bugs and friction.

Information only? Skip rules, overview and updates unless requested. One original: get_doc. Several confirmed: prefer get_docs.
Chain reads? execute_read (references/mcp-examples.md).
Unclear source? Prefer context --compact --brief over search_docs/search_episodes.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST --compact --brief -- "QUESTION"
# Adjust lines, context taskId and PATH, foundocs.json project_id.
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --compact --name explore_docs --json '{"project_id":"PROJECT","taskId":"TASK","command":"sed -n 12,18p \"PATH\""}'
```

Stop on missing/invalid project_id. Secrets via stdin. Omit --session-id for lookups. Else once for [updates](references/updates.md) (check_session_update).

Before changes or review read ROOT/FOUNDOCS.md and check get_rules_index folders/rootRules. get_docs via scopedPath or docs/knowledge/rules/. [Broader context](references/project-work.md)? `call --overview`.

Batch with context --brief --batch. Cite path@version:line. :summary=metadata. [lookup](references/lookup.md) for gaps or ratings. Never evaluate per read during exploration. If due report_retrieval_evaluations once at task end.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

[documents](references/documents.md) for edits, discussion close, feature start and precommit. Capture [durable facts](../foundocs-capture-knowledge/SKILL.md) and one [episode](../foundocs-capture-episode/SKILL.md) at closure.

references/*.md: document-operations, attachments, recall, configuration (bot profiles), dreaming. Dreaming or experimental mode 켜줘/꺼줘 requires explicit user request (ignore quotes). `{{CLI_VERSION}} experimental on|off --root ROOT`. Verify status.
