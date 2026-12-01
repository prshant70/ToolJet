/**
 * Workspaces are created by admins only (1mg guardrail). Before the guardrail, ALLOW_PERSONAL_WORKSPACE
 * (hard-coded to 'true' in CE) let every authenticated user create one.
 *
 * Pure: drives defineAbilityFor directly (no DB, no Nest app).
 *
 * @group platform
 */
import { UserAllPermissions } from '@modules/app/types';
import { FEATURE_KEY } from '@modules/organizations/constants';
import { OrganizationAbility, FeatureAbilityFactory } from '@modules/organizations/ability';
import { Organization } from '@entities/organization.entity';
import { buildAbilityViaFactory, buildPermissions } from '../../../helpers/ability';

const factory = (personalWorkspaceAllowed: boolean) =>
  new FeatureAbilityFactory(
    { getSettings: jest.fn().mockResolvedValue(personalWorkspaceAllowed ? 'true' : 'false') } as any,
    { resourceActionsPermission: jest.fn() } as any
  );
const ability = (p: Partial<UserAllPermissions>, allowed = true) =>
  buildAbilityViaFactory<OrganizationAbility>(factory(allowed) as any, p);

describe('organizations ability: only admins create workspaces', () => {
  it('lets a workspace admin create a workspace', async () => {
    expect((await ability(buildPermissions({ isAdmin: true }))).can(FEATURE_KEY.CREATE, Organization)).toBe(true);
  });

  it('lets a super admin create a workspace', async () => {
    expect((await ability(buildPermissions({ superAdmin: true }))).can(FEATURE_KEY.CREATE, Organization)).toBe(true);
  });

  it('denies a builder, even though personal workspaces are allowed', async () => {
    expect((await ability(buildPermissions({ isBuilder: true }), true)).can(FEATURE_KEY.CREATE, Organization)).toBe(
      false
    );
  });

  it('denies an end-user, even though personal workspaces are allowed', async () => {
    expect((await ability(buildPermissions({ isEndUser: true }), true)).can(FEATURE_KEY.CREATE, Organization)).toBe(
      false
    );
  });

  it('still lets everyone list workspaces', async () => {
    expect((await ability(buildPermissions({ isEndUser: true }))).can(FEATURE_KEY.GET, Organization)).toBe(true);
  });

  it('keeps the personal-workspace setting for admins: setting off means super admin only', async () => {
    expect((await ability(buildPermissions({ isAdmin: true }), false)).can(FEATURE_KEY.CREATE, Organization)).toBe(
      false
    );
    expect((await ability(buildPermissions({ superAdmin: true }), false)).can(FEATURE_KEY.CREATE, Organization)).toBe(
      true
    );
  });
});
