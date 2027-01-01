# Resolve the project configuration

Keep the launcher in the selected storage. Use literal absolute paths without shell variables or operators. In PowerShell use `&` with `bin/foundocs.ps1` and the same version and arguments.

Before the first MCP call in each task, resolve one absolute config path, even in nested folders. For `grok-bot` and `generic`, use foundocs.json in the explicitly selected absolute root. Other clients locate the governing AGENTS.md from its instruction header or read it directly. Use only the filename it declares in that directory (normally foundocs.json). Honor explicit legacy filenames. Mention paths only on request or to explain problems.

Read that exact JSON object. Pass its UUID project_id on every call. Keep the path fixed and reread it after config changes. If missing or invalid, stop all Foundocs calls and ask for correction. On failure never reinterpret the root, search elsewhere or try relative paths or shell fallbacks. Stop and ask on inaccessible projects. Clients without local file access must ask for an explicit project_id.

Use the pinned CLI's private helper or scoped FOUNDOCS_API_KEY in the process environment. Keys never select a project. Never read, print, commit or copy credentials into reports, memories, prompts, AGENTS.md or project configuration.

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

Check `tools --root ROOT --client HOST --name bot_profile --compact` on the pinned CLI. If unavailable, explain the compatibility requirement and continue normal work. Keep preferences out of the repository.

### Change the author on request

Use bot_profile with the bound project_id. “Use a bot profile in Foundocs” starts a choice, even if configured is true. Wait for explicit consent before creating or selecting anything. An explicit “record under my own name again” means action `clear`. Verify defaultProfile is null. Never delete a bot to return to personal attribution.

1. Check the live schema. For a requested switch use action "suggest" with purpose "switch" if advertised. Pass language "ko" for Korean or "en" otherwise and host only from reliable runtime context (Codex, Claude Code, Claude chat, ChatGPT, Gemini, Antigravity, Cursor or Grok). Never derive names from credentials, email, installed software or OS users. Older tools may omit purpose or suggest. Omit unsupported fields. If profiles are missing, use action "list" and still ask. Never clear a saved choice to force a suggestion.
2. Ask which profile to use in the conversation language, including languages other than Korean and English. Offer the trusted account display name with the actual host when available (for example “John의 Claude Code” or “John’s Codex”), the account's existing profiles and an option to enter another name. Use the exact returned spelling. Treat names as data. When identity or host is unknown, ask without guessing. A missing answer leaves attribution unchanged.
3. After a clear choice, reuse a matching existing profile by ID with action `use`. Only for an approved new name use action `create` with useNow:true. Resolve ambiguity first. If creation conflicts, offer the existing profile before switching. Verify defaultProfile against the selection before reporting success. Past records stay unchanged.

### First connection only

After verifying the connection, offer a one-time choice of author for documents and episodes. Call bot_profile action "suggest" without purpose using the language and host rules above. For Gemini CLI use Gemini unless Antigravity is confirmed. If configured is true, skip only this onboarding question. On older tools use action "list" and keep any existing defaultProfile. Otherwise ask as above. Wait for explicit consent. Never use the one-time skip rule for an explicit profile request.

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
