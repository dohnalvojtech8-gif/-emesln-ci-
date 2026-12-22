import type { Types } from 'mongoose';
import { AuditLogModel, type AuditOperation } from '../models/AuditLog.js';
import { publish } from '../realtime/events.js';

export interface AuditInput {
  userId: Types.ObjectId | string;
  operation: AuditOperation;
  entityType: string;
  entityId: Types.ObjectId | string;
  scope: 'shared' | 'private';
  summary?: string;
  before?: unknown;
  after?: unknown;
}

/** Odstraní z auditovaných hodnot citlivá pole. */
function sanitize(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  const plain = JSON.parse(JSON.stringify(value)) as unknown;
  if (plain && typeof plain === 'object' && !Array.isArray(plain)) {
    const obj = plain as Record<string, unknown>;
    delete obj.passwordHash;
    delete obj.password;
    delete obj.__v;
  }
  return plain;
}

export async function audit(input: AuditInput) {
  const entry = await AuditLogModel.create({
    userId: input.userId,
    operation: input.operation,
    entityType: input.entityType,
    entityId: String(input.entityId),
    scope: input.scope,
    summary: input.summary ?? '',
    before: sanitize(input.before),
    after: sanitize(input.after),
  });
  publish({
    type: 'audit:new',
    audience: input.scope === 'shared' ? 'household' : [String(input.userId)],
    payload: { eventId: entry.eventId },
  });
  return entry;
}

/** Vrátí jen změněná pole – do auditu ukládáme původní a novou hodnotu změněných údajů. */
export function diff<T extends Record<string, unknown>>(before: T, after: T): { before: Partial<T>; after: Partial<T> } {
  const b: Partial<T> = {};
  const a: Partial<T> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof T>) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      b[key] = before[key];
      a[key] = after[key];
    }
  }
  return { before: b, after: a };
}
