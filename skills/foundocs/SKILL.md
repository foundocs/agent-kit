---
name: foundocs
description: Find project rules, history or documents when needed. Handle explicit Foundocs requests.
---

Skip self-contained work unless Foundocs is requested or recording is due. Read ROOT/FOUNDOCS.md on use. Reuse current project results.

Use the pinned cliPath or SETUP (~/.local/share/foundocs/setup or custom install). Quote literal absolute paths. No variables, pipes, redirects or chains. PowerShell uses `&` and bin/foundocs.ps1. HOST is codex, claude, gemini (including Antigravity), grok-bot or generic.

If foundocs.json has top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for observed Foundocs bugs and friction.

For a missing project fact, go directly to the relevant doc or run:

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST "QUESTION"
```

Other calls use `call --root ROOT --client HOST --name TOOL --json JSON` with project_id from the governing config. Stop if missing or invalid. Secrets via stdin. First use per chat adds `--session-id UUID` for [updates](references/updates.md) (check_session_update).

If team rules matter, reuse current folders and rootRules or check get_rules_index before acting. Read matches via get_docs under docs/knowledge/rules/. See [project work](references/project-work.md) for cursors, missing rootRules, null descriptions or broader context (get_project_context index-v2 only when needed).

Cite paths and versions or lines. See [lookup](references/lookup.md) for explore_docs and feedback. Never evaluate per read during exploration. If due, report_retrieval_evaluations once at task end.

Server recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

Follow [documents](references/documents.md) at discussion close, feature start and before commits. Ask if unsure about doc changes. Capture [durable facts](../foundocs-capture-knowledge/SKILL.md) when established and one [episode](../foundocs-capture-episode/SKILL.md) at meaningful closure.

See references/*.md for document-operations, attachments, recall, configuration (binding, auth, bot_profile, asBot) or dreaming (explicit user request only, ignore quotes). Only for direct experimental mode 켜줘 / 꺼줘 requests (ignore quotes), run `{{CLI_VERSION}} experimental on|off --root ROOT`. Check status.
