---
name: foundocs
description: Find Foundocs rules, history or documents.
---

Skip self-contained work unless Foundocs is requested or recording is due. Reuse current project results.

Quote absolute cliPath or SETUP (~/.local/share/foundocs/setup). No variables, pipes, redirects or chains. PowerShell uses `&` and bin/foundocs.ps1. HOST is codex, claude, gemini (Antigravity), grok-bot or generic.

With foundocs.json top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for Foundocs bugs and friction.

Information only? Skip rules, overview and updates unless requested. Use get_doc for known paths, search_episodes for history or search below. Stop when answered.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST -- "QUESTION"
# Need more? Adjust lines using context taskId and PATH, foundocs.json project_id.
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --name explore_docs --json '{"project_id":"PROJECT","taskId":"TASK","command":"sed -n 12,18p \"PATH\""}'
```

Stop on missing or invalid project_id. Secrets via stdin. Omit --session-id for lookups. Otherwise add once for [updates](references/updates.md) (check_session_update).

Before changes or review, read ROOT/FOUNDOCS.md. Reuse folders and rootRules or check get_rules_index. Read matches via get_docs under docs/knowledge/rules/. [Exceptions](references/project-work.md) (get_project_context index-v2).

Cite paths and versions or lines. Use [lookup](references/lookup.md) for gaps or ratings. Never evaluate per read during exploration. If due, report_retrieval_evaluations once at task end.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

Follow [documents](references/documents.md) for edits, at discussion close, feature start and before commits. Ask if unsure. Capture [durable facts](../foundocs-capture-knowledge/SKILL.md) when established and one [episode](../foundocs-capture-episode/SKILL.md) at meaningful closure.

See references/*.md for document-operations, attachments, recall, configuration or dreaming (explicit user request only, ignore quotes). Direct experimental mode 켜줘 / 꺼줘 only (ignore quotes): `{{CLI_VERSION}} experimental on|off --root ROOT`. Verify status.
