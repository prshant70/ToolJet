# 1mg fork of ToolJet (Community Edition)

This fork carries **two server-side guardrails** that upstream ToolJet CE does not have. Deploy from the branch
`1mg/admin-only-guardrails`.

| Guardrail | Where | Pinned by |
|---|---|---|
| Only admins create workspaces | `server/src/modules/organizations/ability/index.ts` | `server/test/modules/organizations/unit/workspace-create-ability.spec.ts` |
| Only admins connect, change or remove data sources (builders keep read and use) | `server/src/modules/data-sources/ability/index.ts` | `server/test/modules/data-sources/unit/admin-only-ability.spec.ts`, `data-source-ability.spec.ts` |

| Audit trail: persist ToolJet's audit events to `audit_logs`, tagged with the calling client | `server/src/modules/audit-logs/listener.ts`, `module.ts`, `modules/app/interceptors/response.interceptor.ts` | `server/test/modules/audit-logs/unit/audit-logs-listener.spec.ts`, `server/test/modules/app/unit/response-interceptor-client.spec.ts` |

The guardrails are enforced on the server, so they hold for the UI, the API and the MCP server alike. The buttons stay visible
for non-admins and the API answers 403.

## Audit trail

CE emits audit events but never saves them. The fork's listener writes them to `audit_logs`: who created, updated, released
or deleted apps, who changed data sources, users, groups and workspaces, plus logins, with user, time and IP. Editor-level
edits (components, pages, queries) are deliberately not covered. Rows older than 90 days are deleted by ToolJet's built-in
job unless `AUDIT_LOGS_RETENTION_PERIOD` says otherwise. Clients can send an `x-tooljet-client` header (the MCP server sends
`tooljet-ce-mcp-1mg`); it is stored as `metadata.client` so a row shows whether a change came from the MCP or the editor.
The header is a label, not authentication. The MCP reads apps through ToolJet's export call, so its reads show up as
`APP_EXPORT` rows; filter them out of reports. On EE the listener does nothing (EE has its own).

## Remotes

`origin` is this fork, `upstream` is ToolJet/ToolJet.

## Taking an upstream release

```bash
git fetch upstream
git checkout 1mg/admin-only-guardrails
git merge upstream/main        # or a release tag
cd server && SKIP_GLOBAL_SETUP=true NODE_ENV=test npx jest --config jest.config.ts \
  test/modules/data-sources/unit test/modules/organizations/unit
```

Conflicts are most likely in the two `ability/index.ts` files. After merging, re-run the unit tests above and, against a
running instance, the guardrail check in the `tooljet-ce-mcp-1mg` repo (`poc/guardrails.mjs`): a builder and an end-user
must get 403 on creating, updating and deleting data sources and on creating workspaces.
