# Direct MCP lookups

`Transport closed`? [Reconnect MCP or use the project-pinned CLI](configuration.md#mcp-disconnects).

Replace PROJECT with foundocs.json project_id, A/B with preview IDs, TASK with the task UUID, READ and BATCH with fresh UUIDs. Check outer ok before using data. For unfamiliar options or version differences inspect only inputSchema from `tools --root ROOT --client HOST --name TOOL --compact`. Avoid full specs. HOST is codex, claude, gemini (Antigravity), grok-bot or generic.

## search_docs

```json
{"project_id":"PROJECT","query":"retention","view":"preview"}
```

Use data.items[].id, scopedPath, title, tldr and optional retrievalContext. Continue with cursor from data.nextCursor. Previews record no retrievals.

## get_docs

```json
{"project_id":"PROJECT","taskId":"TASK","readId":"READ","purpose":"Verify retention limits","items":[{"id":"A"},{"id":"B"}]}
```

Use 1–50 items, each with exactly one id or path. Check data.items[] by index and ok. Read error on failure or item.data.{id,path,version,bodyMarkdown} on success. For non-null nextOffset send it as offset with that item's versionToken. Reuse data.readId, taskId, scope and purpose. See [batch limits](document-operations.md).

Match optional **data.retrievals** by contentId + version to item.data.id + version for retrievalId. Check data.retrievalWarnings if present.

## report_retrieval_evaluations

At task end follow [lookup policy](lookup.md). Send 1–50 items, each with exactly one contentId, path or retrievalId.

```json
{"project_id":"PROJECT","taskId":"TASK","requestId":"BATCH","compact":true,"items":[{"contentId":"A","verdict":"beneficial"},{"contentId":"B","verdict":"not_beneficial"}]}
```

Read data.summary.{evaluated,beneficial,notBeneficial}. Without compact, read data.items[].{retrievalId,evaluationId,verdict}.
