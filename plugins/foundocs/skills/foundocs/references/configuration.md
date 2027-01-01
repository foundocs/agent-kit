# Plugin configuration

Follow [binding](binding.md) before any project operation. OAuth, token refresh and reconnect belong to the host. No credentials in chat, files, diagnostics or reports.

## MCP disconnects

On a transport failure reconnect in the host. A successful HTTP status alone does not establish tool success. Check the host's tool error and the result envelope. Report the exact sanitized error and operation. Stop on authentication, permission or binding failure. Never try another project, key or identity. On uncertain writes reuse only identical input and requestId. On output validation errors investigate the host and server schemas without assuming a login problem.

## Personal bot profiles

Choose optional bot attribution in the Foundocs OAuth consent screen. Reconnect to change the grant. Keep profile preferences out of project files. The OAuth connection does not expose the npm bridge's bot_profile tool or issue one-time dashboard login links. Use the regular Foundocs sign-in flow for the dashboard.

## Product feedback

Only submit when enable_feedback in this project's configuration is true and the user has not opted out. Change the setting only on direct request. For a distinct Foundocs issue use submit_feedback with project_id, enable_feedback:true, kind, title, a sanitized body and a fresh UUID requestId. Omit private project data, logs, prompts and credentials.

## Skills

An installed plugin already contains the skills. Use its marketplace update flow. Never overwrite the plugin cache. No skill check is needed for a lookup. When explicitly asked for standalone skills and the host supports file operations, use get_skills with known_version only if the complete local version has already been verified. On unchanged stop. Otherwise use the [local helpers](local-helpers.md) sync-skills script with the authenticated response. It fetches manifestUrl and checks sha256 before fetching individual files outside the model context. If a host cannot run it, get_skills with include_files:true can provide individual pinned URLs and hashes for a trusted equivalent downloader. Accept only HTTPS raw.githubusercontent.com/foundocs/foundocs-setup/<40-hex-commit>/plugins/foundocs/skills/ paths. Require a matching relative path, one commit, no dot segments, symlinks, redirects or duplicate destinations. Verify every byte count and SHA-256 against the authenticated response in a private staging directory before installing into the authorized skills location. Never execute downloaded code during installation. Preserve existing files and ask before replacement. Use the host's plugin install flow when download or verification is unavailable.
