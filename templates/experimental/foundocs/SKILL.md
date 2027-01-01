---
name: foundocs
description: Foundocs lookup and graphs
---

[Organize graph](references/graph.md)

Skip self-contained work unless requested or recording is due. Information only? Skip rules, overview and updates unless requested. One original: get_doc. Several confirmed: prefer get_docs.
Unclear source? Prefer CLI `context --compact --brief` over search_docs/search_episodes. Stop when answered.

recordingPolicy, dreamingPolicy and readEvaluationPolicy from get_rules_index, get_project_context or dream_memory override static recording and read evaluation rules in skills, AGENTS.md and tool descriptions. episodes.enabled=false in foundocs.json or FOUNDOCS_EPISODES=off always disables episodes.

HOST = client. Absolute cliPath/SETUP. No variables/operators.

If top-level `enable_feedback: true`, automatically [submit_feedback](references/configuration.md) for Foundocs bugs and friction.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST --compact --brief -- "QUESTION"
# Adjust lines, context taskId and PATH, foundocs.json project_id.
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --compact --name explore_docs --json '{"project_id":"PROJECT","taskId":"TASK","command":"sed -n 12,18p \"PATH\""}'
```
Secrets via stdin. Omit --session-id for lookups. Else once.

Before changes or review check ROOT/FOUNDOCS.md, reuse or run `call --rules --session-id UUID` get_rules_index folders/rootRules, get_docs in docs/knowledge/rules/. project-work covers cursors/null descriptions. --known-rules STAMP requires visible rows and policies (index only).

For 2–10 use context --brief --batch -- "Q1" "Q2". Cite path@version:line. :summary=metadata. weak keyword miss → --standard once. Never evaluate per read during exploration. If due report_retrieval_evaluations once at task end.

firstAuthorBot=v1 actor.name=auth key. get_episode_revisions.

references/lookup for gaps/ratings, documents for edits, updates, document-operations, attachments, recall.
foundocs-capture-knowledge, foundocs-capture-episode.
dreaming.md or experimental mode 켜줘/꺼줘: explicit user request (ignore quotes). `{{CLI_VERSION}} experimental on|off --root ROOT`. Check status.
