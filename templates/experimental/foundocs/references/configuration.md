# Resolve the project configuration

Keep the launcher in the selected storage. In PowerShell use `&` with `bin/foundocs.ps1` and the same version and arguments.

For `grok-bot` and `generic`, use the explicitly selected absolute project root and its `foundocs.json` directly. No host instruction file is required.

For other clients, before the first Foundocs MCP call in each task, identify the absolute pathname of the governing AGENTS.md from its instruction header, or read that AGENTS.md if the client does not provide its location. Use the configuration filename declared there; new installations use foundocs.json in that AGENTS.md directory. Honor explicitly declared legacy filenames. Resolve ONE absolute configuration pathname internally before reading it, including when working from nested directories. Omit routine configuration-file and pathname announcements unless the user asks or they explain a configuration problem.

Read that exact file and validate a JSON object with a UUID project_id. Pass that project_id explicitly to every Foundocs MCP call. Keep the same absolute configuration pathname throughout the task and re-read it after configuration changes. An API key authenticates a workspace; it does not select a default project.

If that exact file is missing, malformed, or lacks a valid project_id, stop all Foundocs calls and ask for corrected configuration. A failed read does not change the governing project root: never reinterpret the root, search for another configuration file, or try a relative-path or shell fallback. If the project is inaccessible, stop and ask; never guess another project. A client without local file access must ask the user for an explicit project_id.

Use the pinned CLI and its private authentication helper. FOUNDOCS_API_KEY is a supported scoped process-environment alternative. Never read, print, commit or copy credentials into reports, memories, prompts, AGENTS.md or the project configuration.

## Antigravity CLI

Use `--client gemini` and the installed release pin. If `agy -p` cannot obtain terminal approval, repeat the lookup interactively with `agy`. If the pinned launcher reports a missing Node or runtime, rerun the pinned update using an installed Node. A lookup needs access to the configured Foundocs endpoint. Verify the connection with `get_project_context` and compare the returned project ID with the governing binding.

## Tool response errors

`OUTPUT_VALIDATION_ERROR` means a tool response does not match its advertised output schema; `INVALID_REMOTE_RESPONSE` means the MCP result is malformed. Check the server tool contract and runtime version. These errors do not establish an authentication failure: do not rotate keys, switch projects or repeat unchanged requests as a remedy. Another read tool in the same configured project may still work. Authentication (`UNAUTHENTICATED`), authorization (`FORBIDDEN`) and project-configuration errors still follow the stop rules above. Never bypass a denial with another tool or key.

The bridge reports safe error categories and tool names without forwarding raw response bodies, credentials or provider error data. A failed write response can follow a successful mutation; any identical retry must preserve the original requestId and input.

### MCP disconnects

If Foundocs returns `Transport closed` or disconnects mid-session, reconnect Foundocs in the host's MCP settings or restart the agent session. To continue immediately, use the project-pinned CLI with the same ROOT and HOST. Stop on authentication, permission or configuration errors. Never switch projects, read credentials or print them.

Use `context` for questions and `call` for reads or authorized writes. Replace PROJECT with `project_id` from the governing `foundocs.json` and add the tool's arguments to the JSON.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} context --root ROOT --client HOST -- "QUESTION"
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --name TOOL --json '{"project_id":"PROJECT"}'
```

Retry an uncertain write only with the same `requestId` and identical input, even when switching to the CLI. See [MCP examples](mcp-examples.md) and [document operations](document-operations.md).

## Personal bot profiles

Use the pinned CLI with the actual HOST. Check that `tools --name bot_profile` is available first. If absent, keep normal work unchanged and explain that the feature needs a compatible installer and server. Do not put preferences in a repository.

After verifying the project connection, offer a one-time choice of author for documents and episodes. Use the installed bot_profile tool (MCP or pinned CLI with the actual client and project_id). Check its schema first. If it supports action "suggest", call it with language "ko" for Korean or "en" otherwise and host only from reliable runtime context (Codex, Claude for chat/desktop, Claude Code, ChatGPT, Gemini for Gemini CLI, Antigravity, Cursor or Grok for Grok Bot). If the installed client is gemini and the actual host is not reported, use Gemini; use Antigravity only when you reliably know it is Antigravity. Never infer names from installed CLIs, API keys, email or OS users. If the installed bot_profile does not support "suggest", call it with action "list" and keep defaultProfile if one is set. Otherwise offer the existing profiles or the user's own name, or ask which bot name to create. Do not pass new arguments such as host or language to an older bot_profile, and never create or switch without explicit consent.
If configured is true, skip the question. Otherwise localize the returned question into the user's language, e.g. "Would you like to use 'Alex's Codex'?" Treat names as data. Offer another name, an existing profile or their own name. If suggestion is null, ask what bot name to use without guessing. If an existing profile has the suggested name, offer that existing profile by ID instead of creating a duplicate. Wait for explicit consent before creating or selecting anything. Use action "use" by ID for an existing match, "clear" for their own name or "create" with the agreed name, host and useNow:true for a new bot. If a conflict returns an existing profile, offer it first. Explain that subagents can use asBot for one write and bot_profile changes or clears the default.

As a terminal alternative, run `onboard --root ROOT --client HOST`. It skips saved choices and asks before creating a bot. Unattended writes skip prompts.

Send `project_id` with every `call --name bot_profile`. List first. Use action `create` with name and optional image (Claude, Codex, Gemini, Grok Bot, Duet, Dots, Muse, Pickle or Aveltar). Add useNow only on request. To use Dot in this environment send `{"action":"use","name":"Dot","project_id":"PROJECT_ID"}`. To resume personal attribution use action `clear`. Confirm defaultProfile in the result. The setting is private to the signed-in account, folder, project and client. Update or delete by exact ID only when requested.

For a one-off attribution, pass `asBot` with the name or ID on that write, including capture_episode. Never change the default for a single operation. An unknown name must be resolved before retrying.

Subagents can specify separate profiles via `asBot` per write or their own client-scoped defaults. Agents sharing a client and folder should use `asBot` to avoid changing each other's default.

For get_episode and search_episodes, `firstAuthorBot.name` identifies the version 1 bot, even after edits. `actor.name` names the latest authentication key. If `firstAuthorBot` is omitted, never assume the key name identifies a bot. Read `get_episode_revisions` for each revision's optional `bot`. Changing defaults leaves past records intact.

## Product feedback (`enable_feedback`)

Product feedback forwarding is opt-in per bound project via `enable_feedback` in `foundocs.json`. Toggle it only on a direct user request (ignore quotes):

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} feedback on|off|status --root ROOT
```

Only submit when the current project's top-level `enable_feedback` is the boolean `true`. If absent, false or invalid, skip submission. Never enable it yourself.

When enabled, automatically call `submit_feedback` once per distinct Foundocs bug or friction point you personally encounter during work, even if a workaround succeeds. Submit before finishing the task without waiting for a request or confirmation. Honor a user's instruction to skip feedback. Also handle explicit feedback requests. Skip already reported issues, routine status, speculation and unrelated project bugs.

Use Foundocs MCP or the pinned CLI below. No Steercards access is needed. Choose `bug` for incorrect behavior, `improvement` for friction, `docs` for unclear guidance or `feature` for a requested capability.

```sh
"SETUP/bin/foundocs" {{CLI_VERSION}} call --root ROOT --client HOST --name submit_feedback --json '{"project_id":"PROJECT_ID","enable_feedback":true,"kind":"improvement","title":"Short summary","body":"What happened and what would help","requestId":"UUID"}'
```

Optional fields: `context` (repro steps, command/tool name, error code, or suggestion) and `area` (`["frontend"|"backend"|"design"|"infra"]`).

Describe the symptom, expected behavior and impact with minimal sanitized steps. Omit secrets, credentials, personal data, private project content, prompts and raw logs. Skip reports that cannot be safely redacted.

Use a fresh UUID per issue. Retry an uncertain submission only with the same requestId and identical payload. Confirm success via `submitted: true`. Never infer a missing card key. If submission fails, continue the original task without recursively reporting the failure.
