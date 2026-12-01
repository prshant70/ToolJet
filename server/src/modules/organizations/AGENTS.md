# organizations module

Owns Workspaces (the `Organization` entity is the Workspace concept): listing, update, unique-name checks. Creation itself lives in `setup-organization` but is authorized here.

## Key files

| File | Role |
|---|---|
| `ability/index.ts` | `FeatureAbilityFactory`: CASL rules for workspace list/create/update/archive |
| `constants/` | `FEATURE_KEY` values |
| `../setup-organization/` | `POST /api/organizations` (create + switch into the new workspace) |

## Invariants & gotchas

- **1mg fork guardrail: only admins create workspaces.** Upstream lets every user create one while `ALLOW_PERSONAL_WORKSPACE` is on. Here `CREATE` and `CHECK_UNIQUE` need a super admin, or a workspace admin with the setting on. Pinned by `test/modules/organizations/unit/workspace-create-ability.spec.ts`. Re-check after every upstream merge.
- In CE, `InstanceSettingsUtilService.getSettings` ignores the `instance_settings` table and returns hard-coded defaults (`ALLOW_PERSONAL_WORKSPACE` is always `'true'`). Editing the row does nothing.
- `setDefaultWorkspace` is EE-only (throws in CE).
- Listing workspaces is allowed for everyone; update is admin-only.
