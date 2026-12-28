---
name: foundocs
description: Foundocs lookup.
---

Skip self-contained work unless Foundocs is requested or recording is due. Information only? Skip rules, overview and updates unless requested. Use get_doc or search directly.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

HOST: codex, claude, gemini (Antigravity), grok-bot or generic. Absolute cliPath or SETUP (~/.local/share/foundocs/setup). No variables, pipes, redirects or chains.

With foundocs.json top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for observed Foundocs bugs and friction.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST --compact --brief -- "QUESTION"
```
Reuse root/client. call --name TOOL --json JSON with project_id. Secrets via stdin. Omit --session-id for lookups. Else add once ([updates](references/updates.md)).

Before changes or review: ROOT/FOUNDOCS.md, reuse or run `call --rules --session-id UUID` (get_rules_index). Folders, rootRules, get_docs in docs/knowledge/rules/. [See cursors, missing rootRules, null descriptions, overview, commits](references/project-work.md). --known-rules STAMP requires visible rows and policies (index only).

For 2–10 use context --batch -- "Q1" "Q2". Cite exact/strong path@version:line or #offsets. :summary is metadata. Partial/none: targeted lines. Legacy weak keyword miss: --standard once. [Lookup](references/lookup.md). Never evaluate per read during exploration. If due, report_retrieval_evaluations once at task end.

firstAuthorBot = v1 bot. actor.name = auth key. Bots: get_episode_revisions.

references/*.md: configuration, documents, document-operations, attachments, recall, dreaming (explicit user request only, ignore quotes).
foundocs-capture-knowledge, foundocs-capture-episode.
Direct experimental mode 켜줘 / 꺼줘 only (ignore quotes): `{{CLI_VERSION}} experimental on|off --root ROOT`. Check status.
