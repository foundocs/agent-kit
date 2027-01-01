# Foundocs integration choices

Use the Codex or Claude Code plugin when you want the host to handle OAuth and distribute skills. Keep the npm installation for its managed CLI, automated command workflows, other hosts, or an existing API key setup. Choose one integration per folder.

| Workflow | npm installation | OAuth plugin |
| --- | --- | --- |
| Authentication | Managed API key and local launcher | Host sign-in, consent, refresh and grant revocation |
| Project selection | Project or workspace installation and CLI binding | Explicit project selection or creation, then a checked folder binding. A chat without file access can select a project for that conversation. |
| Rules, search and edits | MCP bridge or CLI | Host MCP tools with explicit project ID |
| Capture, episode, graph and Dreaming | Installed skills and CLI support | Bundled skills and host MCP. The local episode helper checks binding and opt-outs before preparing the call. |
| Local conversation review | CLI history reader and delegated analysis | The same history reader with a separate private progress directory. Requires permission, local Node and native delegation. Without them, report incomplete coverage and continue with stored documents. |
| Initial import | Local selection UI and CLI writer | Review in chat, select exact drafts, then write through MCP. The local helper validates the same drafts and computes stable write IDs. |
| Local image or scene up to 4 MiB | Bridge reads the selected file | One-use ticket, private stdin and the local helper. Without these, only the ordinary MCP upload tools and their smaller limits are available. |
| CLI-only features | Compact output, unchanged-rule stamps, diagnostics, migration, rollback and legacy checkpoint replay | Keep the CLI for these commands. OAuth clients cannot issue unrestricted dashboard login links. |
| Updates | npm and the pinned launcher | Marketplace updates. Standalone skills use the optional verified downloader on explicit request. |

Local helpers need Node.js 22.19 or later with shell and filesystem access. They do not install packages or read host credentials. See [helper inputs and privacy boundaries](../plugins/foundocs/skills/foundocs/references/local-helpers.md).

## Token measurements

Run from this repository after `npm ci`. The first command needs only this checkout. The second optionally exercises in-process discovery against a compatible Foundocs server checkout with its dependencies installed. It uses fixture identities and the real MCP SDK. No model or external service is called.

```sh
node eval/plugin-tokens.mjs
"$PRODUCT_ROOT/apps/server/node_modules/.bin/tsx" eval/plugin-tokens.mjs "$PRODUCT_ROOT"
```

The script uses the o200k_base encoding. Results measure text and JSON payloads. Actual model usage depends on the host's schema projection, lazy discovery, cache, tool calls, context reuse and tokenizer. In particular, a host can omit the full catalog or output schemas from model input.

### Discovery

Sample with npm 0.7.42 and plugin 0.1.0. The full column counts the SDK's serialized tools list. The input column keeps names, descriptions and input schemas. Each column is an independent view of the same catalog.

| Connection | Tools | Full | Input only | Single get_doc input | Initialization instructions |
| --- | ---: | ---: | ---: | ---: | ---: |
| npm managed bridge | 52 | 78,063 | 34,486 | 950 | 83 |
| API key, direct | 49 | 79,179 | 35,656 | 981 | 637 |
| OAuth plugin | 52 | 76,675 | 33,197 | 919 | 153 |
| ChatGPT-specific OAuth projection | 52 | 13,098 | 10,186 | 288 | 153 |

The bridge shortens some descriptions and includes local tools. The plugin has its own tool mix. In this sample npm saves initialization instructions but its input catalog is about 4% larger than the plugin's. The ChatGPT projection is client-specific. Its size cannot be assumed for Claude Code or Codex.

The four skill headers measured 161 tokens for the npm installation and 173 for the plugin. Reading the main skill measured 573 and 555 respectively. Claude Code 2.1.358 separately estimated 193 always-on tokens for this plugin and about 520–660 on demand per skill, excluding MCP. Recheck with `node check-plugin-hosts.mjs` when both hosts are installed.

### Skills and repeated work

For a 31-file build, returning the entire plugin skill tree as an inline JSON response cost about 39,000 tokens. Returning the URL and digest of the pinned manifest cost about 100. Asking for all individual file URLs, sizes and digests cost about 3,600. An unchanged version cost 14. Bundled skills need zero update calls for ordinary use. File downloads bypass the model context. The script reports whether the server pin matches the current manifest. Otherwise it uses a commit-shaped fixture. Hashes and source changes affect these numbers.

The 12-rule fixture costs 396 tokens per raw result. The npm CLI compact renderer produces 314 on first use and 12 with a matching stamp in the same session. That saving requires the compact CLI path and unchanged rules. Calling the same MCP tool through an npm bridge alone does not opt into that renderer. Either host can also reuse already visible, current context at zero additional retrieval cost. These figures exclude the request and any host framing.
