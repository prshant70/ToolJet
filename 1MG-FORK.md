# 1mg fork of ToolJet (Community Edition)

This fork carries **two server-side guardrails** that upstream ToolJet CE does not have. Deploy from the branch
`1mg/admin-only-guardrails`.

| Guardrail | Where | Pinned by |
|---|---|---|
| Only admins create workspaces | `server/src/modules/organizations/ability/index.ts` | `server/test/modules/organizations/unit/workspace-create-ability.spec.ts` |
| Only admins connect, change or remove data sources (builders keep read and use) | `server/src/modules/data-sources/ability/index.ts` | `server/test/modules/data-sources/unit/admin-only-ability.spec.ts`, `data-source-ability.spec.ts` |

Both are enforced on the server, so they hold for the UI, the API and the MCP server alike. The buttons stay visible
for non-admins and the API answers 403.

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
