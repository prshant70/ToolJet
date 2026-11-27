/**
 * Data sources are connected and removed by admins only (1mg guardrail). Builders and end-users keep
 * read access and can still USE data sources in apps, but cannot create, change, scope-change or delete them,
 * whatever their granular permissions say (the default Builder group carries dataSourceCreate/Delete and
 * isAllConfigurable, which this guardrail must override).
 *
 * Pure: drives defineAbilityFor directly (no DB, no Nest app).
 *
 * @group platform
 */
import { UserAllPermissions } from '@modules/app/types';
import { MODULES } from '@modules/app/constants/modules';
import { FEATURE_KEY } from '@modules/data-sources/constants';
import { FeatureAbility, FeatureAbilityFactory } from '@modules/data-sources/ability';
import { DataSource } from '@entities/data_source.entity';
import { buildAbilityViaFactory, buildPermissions } from '../../../helpers/ability';

const factory = () => new FeatureAbilityFactory({ resourceActionsPermission: jest.fn() } as any);
const ability = (p: Partial<UserAllPermissions>, request?: unknown) =>
  buildAbilityViaFactory<FeatureAbility>(factory(), p, { moduleName: '', features: [] }, request);

const MANAGE = [FEATURE_KEY.CREATE, FEATURE_KEY.UPDATE, FEATURE_KEY.DELETE, FEATURE_KEY.SCOPE_CHANGE];
const READ = [FEATURE_KEY.GET, FEATURE_KEY.GET_BY_ENVIRONMENT, FEATURE_KEY.GET_FOR_APP];

// The default Builder group: create + delete + configure/use every data source.
const builderGroup = {
  dataSourceCreate: true,
  dataSourceDelete: true,
  [MODULES.GLOBAL_DATA_SOURCE]: {
    isAllConfigurable: true,
    isAllUsable: true,
    configurableDataSourceId: [],
    usableDataSourcesId: [],
  },
} as any;

// A user with no data-source grants still carries an (empty) resource-permission object in production.
const noGrants = {
  [MODULES.GLOBAL_DATA_SOURCE]: {
    isAllConfigurable: false,
    isAllUsable: false,
    configurableDataSourceId: [],
    usableDataSourcesId: [],
  },
} as any;

describe('data-sources ability: admin-only management', () => {
  it('lets a workspace admin do everything', async () => {
    const a = await ability(buildPermissions({ isAdmin: true, isBuilder: false, userPermission: builderGroup }));
    for (const f of [...MANAGE, ...READ]) expect(a.can(f, DataSource)).toBe(true);
  });

  it('lets a super admin do everything', async () => {
    const a = await ability(buildPermissions({ superAdmin: true, userPermission: builderGroup }));
    for (const f of [...MANAGE, ...READ]) expect(a.can(f, DataSource)).toBe(true);
  });

  it.each(MANAGE)('denies a builder %s even with the default Builder-group permissions', async (feature) => {
    const a = await ability(buildPermissions({ isBuilder: true, userPermission: builderGroup }));
    expect(a.can(feature, DataSource)).toBe(false);
  });

  it('still lets a builder read data sources and use them in apps', async () => {
    const a = await ability(buildPermissions({ isBuilder: true, userPermission: builderGroup }));
    for (const f of READ) expect(a.can(f, DataSource)).toBe(true);
  });

  it('denies a builder UPDATE on a specific data source granted through a custom group', async () => {
    const a = await ability(
      buildPermissions({
        isBuilder: true,
        userPermission: {
          [MODULES.GLOBAL_DATA_SOURCE]: { isAllConfigurable: false, configurableDataSourceId: ['ds-1'] },
        } as any,
      }),
      { tj_resource_id: 'ds-1' }
    );
    expect(a.can(FEATURE_KEY.UPDATE, DataSource)).toBe(false);
  });

  it.each(MANAGE)('denies an end-user %s', async (feature) => {
    const a = await ability(buildPermissions({ isEndUser: true, userPermission: noGrants }));
    expect(a.can(feature, DataSource)).toBe(false);
  });
});
