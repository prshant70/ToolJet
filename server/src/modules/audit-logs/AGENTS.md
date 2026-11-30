# audit-logs module

Records who changed what, for the Community edition. Persistence is a 1mg fork addition; upstream CE has no writer.

## How it works

- `ResponseInterceptor` (`modules/app/interceptors/response.interceptor.ts`) emits an `auditLogEntry` event after a
  successful, audited request. A handler opts in by setting `RequestContext.setLocals(AUDIT_LOGS_REQUEST_CONTEXT_KEY, {...})`
  (apps, data sources, users, groups, workspaces, logins, access tokens do; editor edits, query CRUD and ToolJet Database
  changes do not).
- `listener.ts` (`AuditLogsListener`) writes each event to the existing `audit_logs` table. `toAuditRow` is the pure mapping.
- `module.ts` loads the listener. The module is loaded per edition (`getImportPath`): CE uses this one, EE/Cloud load
  `ee/audit-logs/module` instead.
- `scheduler.ts` deletes rows older than `AUDIT_LOGS_RETENTION_PERIOD` days (default 90; 0 keeps them forever).

## Invariants and gotchas

- **The listener never throws.** A failed audit write is logged and must not break the request that caused it.
- **CE only.** The listener returns early outside the Community edition, so it cannot double-write if EE ships its own.
- `resource_id` is a uuid column: any other id is kept as `metadata.resourceRef`. Oversized `resource_data` is replaced
  by `{ truncated: true, originalLength }`. The user agent and the client name go in `metadata`.
- **Client tagging:** the `x-tooljet-client` request header (for example `tooljet-ce-mcp-1mg`) becomes `metadata.client`
  and `event.client`. It is self-reported and unauthenticated: a label, never a basis for authorisation. The interceptor
  keeps it to a plain identifier of at most 64 characters.
- **Coverage is coarse by design.** Component, page and query edits in the editor are not audited. The MCP reads app state
  through ToolJet's export call, so MCP reads appear as `APP_EXPORT` rows tagged with the client; filter them in reports.
- `audit_logs` has only a BRIN index on (organization_id, created_at); add indexes if reports filter by user or action.
- Pinned by `test/modules/audit-logs/unit/audit-logs-listener.spec.ts` and
  `test/modules/app/unit/response-interceptor-client.spec.ts`.
