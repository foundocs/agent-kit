---
name: foundocs
description: Foundocs lookup and bot profiles
---

[Organize graph](references/graph.md)

Skip self-contained work unless requested or recording is due. Information only? Skip rules, overview and updates unless requested. One original: get_doc. Several confirmed: prefer get_docs.
Chain reads? execute_read (references/mcp-examples.md).
Unclear source? Prefer context --compact --brief over search_docs/search_episodes.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

HOST=client. Absolute cliPath.

If top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for Foundocs bugs and friction.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST --compact --brief -- "QUESTION"
# Adjust lines, context taskId and PATH, foundocs.json project_id.
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --compact --name explore_docs --json '{"project_id":"PROJECT","taskId":"TASK","command":"sed -n 12,18p \"PATH\""}'
```
Secrets via stdin. Omit --session-id for lookups, else once.

Before changes or review read ROOT/FOUNDOCS.md, reuse or run `call --rules --session-id UUID` get_rules_index rootRules/folders. get_docs via scopedPath. project-work: cursors/null descriptions. --known-rules STAMP needs visible rows and policies (index only).
Optional: call --overview.

For 2–10 use context --brief --batch -- "Q1" "Q2". Cite path@version:line. weak keyword? --standard. Never evaluate per read during exploration. If due report_retrieval_evaluations once at task end.

firstAuthorBot=v1 actor.name=auth key. get_episode_revisions.

references/lookup for gaps/ratings, documents for edits, updates, document-operations, attachments, recall, configuration for bots.
foundocs-capture-knowledge, foundocs-capture-episode.
dreaming.md or experimental mode 켜줘/꺼줘: explicit user request (ignore quotes). `{{CLI_VERSION}} experimental on|off --root ROOT`. Check status.
