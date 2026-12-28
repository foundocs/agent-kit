---
name: foundocs
description: Find project rules, history or documents when needed. Handle explicit Foundocs requests.
---

Skip self-contained work unless Foundocs is requested or recording is due. Reuse current project results.

Quote absolute cliPath or SETUP (~/.local/share/foundocs/setup). No variables, pipes, redirects or chains. PowerShell uses `&` and bin/foundocs.ps1. HOST is codex, claude, gemini (including Antigravity), grok-bot or generic.

If foundocs.json has top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for observed Foundocs bugs and friction.

Information only? Skip rules, overview and updates unless requested. Use get_doc for a known source, search_episodes for past work or search directly below. Stop on sufficient evidence.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST -- "QUESTION"
```

Reuse root/client. call --name TOOL --json JSON with governing project_id. Stop if missing or invalid. Secrets via stdin. Omit --session-id for lookups. First other use adds it for [updates](references/updates.md) (check_session_update).

Before changes or review, read ROOT/FOUNDOCS.md. Reuse folders and rootRules or check get_rules_index. Read matches via get_docs under docs/knowledge/rules/. [Exceptions and broader context](references/project-work.md) (get_project_context index-v2).

Cite paths and versions or lines. See [lookup](references/lookup.md) for explore_docs and feedback. Never evaluate per read during exploration. If due, report_retrieval_evaluations once at task end.

Server recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

Follow [documents](references/documents.md) at discussion close, feature start and before commits. Ask if unsure about doc changes. Capture [durable facts](../foundocs-capture-knowledge/SKILL.md) when established and one [episode](../foundocs-capture-episode/SKILL.md) at meaningful closure.

See references/*.md for document-operations, attachments, recall, configuration (binding, auth, bot_profile, asBot) or dreaming (explicit user request only, ignore quotes). Only for direct experimental mode 켜줘 / 꺼줘 requests (ignore quotes), run `{{CLI_VERSION}} experimental on|off --root ROOT`. Check status.
