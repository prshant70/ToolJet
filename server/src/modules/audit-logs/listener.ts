import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Logger } from 'nestjs-pino';
import { AuditLog } from '@entities/audit_log.entity';
import { dbTransactionWrap } from '@helpers/database.helper';
import { getTooljetEdition } from '@helpers/utils.helper';
import { TOOLJET_EDITIONS } from '@modules/app/constants';
import { AuditLogFields } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** One event must not be able to bloat the table: bigger resource snapshots are replaced by a marker. */
const MAX_RESOURCE_DATA_CHARS = 20_000;

export interface AuditRow {
  userId: string;
  organizationId: string | null;
  actionType: string;
  resourceId: string | null;
  resourceType: string;
  resourceName: string | null;
  resourceData: unknown;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
}

/** Pure mapping from the event ToolJet emits to a row of the existing audit_logs table. */
export function toAuditRow(entry: AuditLogFields): AuditRow {
  const metadata: Record<string, unknown> = { ...(entry.metadata as Record<string, unknown> | undefined) };
  if (entry.userAgent) metadata.userAgent = entry.userAgent;
  if (entry.client) metadata.client = entry.client;

  // resource_id is a uuid column: keep anything else in metadata instead of failing the whole insert.
  const validId = typeof entry.resourceId === 'string' && UUID.test(entry.resourceId);
  if (entry.resourceId && !validId) metadata.resourceRef = entry.resourceId;

  let resourceData: unknown = entry.resourceData ?? null;
  if (resourceData !== null) {
    const size = JSON.stringify(resourceData).length;
    if (size > MAX_RESOURCE_DATA_CHARS) resourceData = { truncated: true, originalLength: size };
  }

  return {
    userId: entry.userId,
    organizationId: entry.organizationId ?? null,
    actionType: entry.actionType,
    resourceId: validId ? entry.resourceId : null,
    resourceType: entry.resourceType,
    resourceName: entry.resourceName ?? null,
    resourceData,
    ipAddress: entry.ipAddress ?? null,
    metadata,
  };
}

/**
 * 1mg fork: persists audit events in the Community edition. ToolJet's ResponseInterceptor emits `auditLogEntry` after
 * every audited change, but CE has no listener, so audit_logs stays empty. The enterprise edition ships its own
 * listener (it loads its own audit-logs module), so this one stays silent outside CE to avoid double writes.
 *
 * It never throws: a failed audit write must not break the request that caused it.
 */
@Injectable()
export class AuditLogsListener {
  constructor(private readonly logger: Logger) {}

  @OnEvent('auditLogEntry', { async: true })
  async handleAuditLogEntry(entry: AuditLogFields): Promise<void> {
    if (getTooljetEdition() !== TOOLJET_EDITIONS.CE) return;
    if (!entry?.userId) return; // nobody to attribute it to
    try {
      await dbTransactionWrap((manager) => manager.insert(AuditLog, toAuditRow(entry) as never));
    } catch (error) {
      this.logger.error(`Failed to write audit log (${entry?.actionType}): ${(error as Error).message}`);
    }
  }
}
