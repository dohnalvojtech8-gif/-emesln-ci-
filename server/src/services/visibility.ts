import { Schema, Types, type QueryFilter } from 'mongoose';
import { z } from 'zod';
import { objectIdString } from '../lib/objectId.js';

/**
 * Viditelnost záznamu (specifikace 2.1):
 * - shared:   vidí všichni členové domácnosti,
 * - private:  vidí pouze vlastník,
 * - selected: vlastník + výslovně vybraní členové.
 *
 * Kontrola probíhá vždy na serveru: dotazy do databáze se filtrují přes `visibleTo`,
 * jednotlivé záznamy se ověřují přes `canView` / `canEdit`.
 */
export const VISIBILITIES = ['shared', 'private', 'selected'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export interface VisibilityFields {
  ownerId: Types.ObjectId;
  visibility: Visibility;
  allowedUserIds: Types.ObjectId[];
}

export const visibilityInput = z
  .object({
    visibility: z.enum(VISIBILITIES),
    allowedUserIds: z.array(objectIdString).max(10).default([]),
  })
  .transform((v) => ({
    visibility: v.visibility,
    // U jiné než „selected“ viditelnosti seznam vybraných členů nedává smysl – vyprázdníme ho.
    allowedUserIds: v.visibility === 'selected' ? [...new Set(v.allowedUserIds)] : [],
  }));

/** Mongoose plugin, který přidá pole vlastníka a viditelnosti a odpovídající index. */
export function visibilityPlugin(schema: Schema): void {
  schema.add({
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    visibility: { type: String, enum: VISIBILITIES, required: true, default: 'private' },
    allowedUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
  });
  schema.index({ visibility: 1, allowedUserIds: 1 });
}

/** Filtr dotazu: pouze záznamy, které smí daný uživatel vidět. */
export function visibleTo<T = unknown>(userId: Types.ObjectId | string): QueryFilter<T> {
  const id = new Types.ObjectId(String(userId));
  return {
    $or: [{ visibility: 'shared' }, { ownerId: id }, { visibility: 'selected', allowedUserIds: id }],
  } as QueryFilter<T>;
}

const sameId = (a: unknown, b: unknown) => String(a) === String(b);

export function canView(doc: Pick<VisibilityFields, 'ownerId' | 'visibility' | 'allowedUserIds'>, userId: unknown): boolean {
  if (sameId(doc.ownerId, userId)) return true;
  if (doc.visibility === 'shared') return true;
  if (doc.visibility === 'selected') return doc.allowedUserIds.some((id) => sameId(id, userId));
  return false;
}

/** Upravovat smí vlastník; společné záznamy smí upravovat všichni členové (každá změna se audituje). */
export function canEdit(doc: Pick<VisibilityFields, 'ownerId' | 'visibility'>, userId: unknown): boolean {
  return sameId(doc.ownerId, userId) || doc.visibility === 'shared';
}

/** Měnit viditelnost, vlastníka a oprávnění smí pouze vlastník. */
export function canManage(doc: Pick<VisibilityFields, 'ownerId'>, userId: unknown): boolean {
  return sameId(doc.ownerId, userId);
}
