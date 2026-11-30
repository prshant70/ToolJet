/**
 * 1mg fork: CE persists audit events. ToolJet's response interceptor emits `auditLogEntry` after audited changes, but CE
 * has no listener, so nothing is recorded and the audit_logs table stays empty. This listener writes them.
 *
 * Pure unit: the database helper is mocked (no DB, no Nest app).
 *
 * @group platform
 */
const insert = jest.fn();
jest.mock('@helpers/database.helper', () => ({
  dbTransactionWrap: jest.fn(async (op: (m: unknown) => unknown) => op({ insert })),
}));
const edition = jest.fn();
jest.mock('@helpers/utils.helper', () => ({ getTooljetEdition: () => edition() }));

import { AuditLog } from '@entities/audit_log.entity';
import { AuditLogsListener, toAuditRow } from '@modules/audit-logs/listener';

const UUID = '5ccfc285-9183-4933-8325-978173a874d6';
const entry = (over: Record<string, unknown> = {}) => ({
  userId: 'a2df89f7-1d6c-4609-a935-47f2374706f1',
  organizationId: '67dda54e-d519-4c68-b63a-5dcae70ed296',
  resourceId: UUID,
  resourceType: 'app',
  resourceName: 'Check-in',
  actionType: 'APP_UPDATE',
  ipAddress: '10.0.0.7',
  userAgent: 'Mozilla/5.0',
  metadata: { route: '/apps/:id' },
  ...over,
});

describe('toAuditRow', () => {
  it('maps the event to an audit_logs row, keeping user agent and client in metadata', () => {
    const row = toAuditRow(entry({ client: 'tooljet-ce-mcp-1mg' }) as never);
    expect(row).toMatchObject({
      userId: 'a2df89f7-1d6c-4609-a935-47f2374706f1',
      organizationId: '67dda54e-d519-4c68-b63a-5dcae70ed296',
      actionType: 'APP_UPDATE',
      resourceId: UUID,
      resourceType: 'app',
      resourceName: 'Check-in',
      ipAddress: '10.0.0.7',
      metadata: { route: '/apps/:id', userAgent: 'Mozilla/5.0', client: 'tooljet-ce-mcp-1mg' },
    });
  });

  it('keeps a non-uuid resource id in metadata instead of failing the insert (resource_id is a uuid column)', () => {
    const row = toAuditRow(entry({ resourceId: 'my-app-slug' }) as never);
    expect(row.resourceId).toBeNull();
    expect(row.metadata).toMatchObject({ resourceRef: 'my-app-slug' });
  });

  it('replaces an oversized resourceData with a marker so one event cannot bloat the table', () => {
    const row = toAuditRow(entry({ resourceData: { blob: 'x'.repeat(50_000) } }) as never);
    expect(row.resourceData).toEqual({ truncated: true, originalLength: expect.any(Number) });
  });

  it('leaves small resourceData untouched', () => {
    expect(toAuditRow(entry({ resourceData: { name: 'a' } }) as never).resourceData).toEqual({ name: 'a' });
  });

  it('allows events without a workspace (for example some logins)', () => {
    expect(toAuditRow(entry({ organizationId: undefined }) as never).organizationId).toBeNull();
  });
});

describe('AuditLogsListener', () => {
  const logger = { error: jest.fn(), warn: jest.fn() };
  let listener: AuditLogsListener;

  beforeEach(() => {
    // Not resetAllMocks(): that would also wipe the mocked database helper's implementation.
    insert.mockReset();
    edition.mockReset();
    logger.error.mockReset();
    edition.mockReturnValue('ce');
    insert.mockResolvedValue(undefined);
    listener = new AuditLogsListener(logger as never);
  });

  it('writes the event to audit_logs in the Community edition', async () => {
    await listener.handleAuditLogEntry(entry() as never);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith(
      AuditLog,
      expect.objectContaining({ actionType: 'APP_UPDATE', userId: expect.any(String) })
    );
  });

  it('does nothing outside the Community edition (EE ships its own audit listener; avoids double writes)', async () => {
    for (const e of ['ee', 'cloud']) {
      edition.mockReturnValue(e);
      await listener.handleAuditLogEntry(entry() as never);
    }
    expect(insert).not.toHaveBeenCalled();
  });

  it('ignores events with no user, since there is nobody to attribute them to', async () => {
    await listener.handleAuditLogEntry(entry({ userId: undefined }) as never);
    expect(insert).not.toHaveBeenCalled();
  });

  it('never throws into the request pipeline when the insert fails; it logs instead', async () => {
    insert.mockRejectedValue(new Error('db down'));
    await expect(listener.handleAuditLogEntry(entry() as never)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalled();
  });
});
