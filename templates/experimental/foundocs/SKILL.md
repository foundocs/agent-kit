---
name: foundocs
description: Foundocs lookup
---

Skip self-contained work unless Foundocs is requested or recording is due. Information only? Skip rules, overview and updates unless requested. Use get_doc or search.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

HOST: codex/claude/gemini (Antigravity)/grok-bot/generic. Absolute cliPath or SETUP (~/.local/share/foundocs/setup). No shell operators or variables.

If top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for Foundocs bugs and friction.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST --compact --brief -- "QUESTION"
# Need more? Adjust lines using context taskId and PATH, foundocs.json project_id.
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --name explore_docs --json '{"project_id":"PROJECT","taskId":"TASK","command":"sed -n 12,18p \"PATH\""}'
```
Secrets via stdin. Omit --session-id for lookups. Else once.

Before changes or review: ROOT/FOUNDOCS.md, reuse or run `call --rules --session-id UUID` (get_rules_index). Folders, rootRules, get_docs under docs/knowledge/rules/. project-work covers cursors, null descriptions. --known-rules STAMP needs visible rows and policies (index only).

For 2–10 use context --batch -- "Q1" "Q2". Cite path@version:line/#offsets. :summary=metadata. Legacy weak keyword miss: --standard once. Never evaluate per read during exploration. If due, report_retrieval_evaluations once at task end.

firstAuthorBot=v1 bot, actor.name=auth key. get_episode_revisions.

references/*.md: lookup for gaps/ratings, documents for edits, updates, document-operations, attachments, recall, dreaming.
foundocs-capture-knowledge, foundocs-capture-episode.
Dreaming or experimental mode 켜줘/꺼줘 requires explicit user request (ignore quotes). `{{CLI_VERSION}} experimental on|off --root ROOT`. Verify status.
