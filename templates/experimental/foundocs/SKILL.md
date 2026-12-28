---
name: foundocs
description: Project rules, docs and recall.
---

Skip self-contained work unless Foundocs is requested or recording is due. On use read ROOT/FOUNDOCS.md.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

HOST: codex, claude, gemini (Antigravity), grok-bot or generic. Quote absolute cliPath or SETUP (~/.local/share/foundocs/setup). No variables, pipes, redirects or chains.

If foundocs.json has top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for observed Foundocs bugs and friction.

Missing facts (standard JSON unless experimental: true):
```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST --compact --brief "QUESTION"
```
Reuse launcher/root/client. call --name TOOL --json JSON with project_id (secrets via stdin). First use --session-id UUID ([updates](references/updates.md)).

If team rules matter, reuse or run `call --rules --session-id UUID` (get_rules_index). Check folders and rootRules. get_docs matches in docs/knowledge/rules/. [See cursors, missing rootRules, null descriptions, overview, commits](references/project-work.md). --known-rules STAMP with visible rows and policies (index only).

Keep question. For 2–10 use context --batch -- "Q1" "Q2". Cite exact/strong path@version:line or #offsets. :summary is metadata. Partial/none: targeted lines. Legacy weak keyword miss: --standard once. [Lookup](references/lookup.md). Never evaluate per read during exploration. If due, report_retrieval_evaluations once at task end.

firstAuthorBot = v1 bot. actor.name = auth key. Bots: get_episode_revisions.

references/*.md: configuration, documents, document-operations, attachments, recall, dreaming (explicit user request only, ignore quotes).
Facts: foundocs-capture-knowledge. Closure: foundocs-capture-episode.
Direct experimental mode 켜줘 / 꺼줘 only (ignore quotes): `{{CLI_VERSION}} experimental on|off --root ROOT`. Check status.
