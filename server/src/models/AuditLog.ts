import { randomUUID } from 'node:crypto';
import { Schema, model, type InferSchemaType } from 'mongoose';

export const AUDIT_OPERATIONS = [
  'create',
  'update',
  'delete',
  'amount_change',
  'owner_change',
  'visibility_change',
  'permission_change',
  'payment',
  'installment',
  'task_complete',
  'budget_change',
  'goal_change',
  'document_add',
  'login',
  'logout',
  'password_change',
] as const;
export type AuditOperation = (typeof AUDIT_OPERATIONS)[number];

/**
 * Auditní záznam (specifikace 16). Záznamy jsou pouze přidávané –
 * úpravy a mazání přes model jsou zablokované (viz hooky níže).
 * Opravy se zapisují jako nové události.
 */
const auditSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, default: () => randomUUID() },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    at: { type: Date, required: true, default: () => new Date(), index: true },
    operation: { type: String, enum: AUDIT_OPERATIONS, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true },
    /** shared = vidí všichni členové; private = jen `userId` (soukromá historie). */
    scope: { type: String, enum: ['shared', 'private'], required: true },
    summary: { type: String, default: '' },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
  },
  { collection: 'audit_logs', versionKey: false },
);
auditSchema.index({ scope: 1, at: -1 });
auditSchema.index({ entityType: 1, entityId: 1, at: -1 });

const immutable = function (this: unknown, next?: (err?: Error) => void) {
  const err = new Error('Auditní záznamy nelze upravovat ani mazat.');
  if (next) return next(err);
  throw err;
};
auditSchema.pre(
  /^(updateOne|updateMany|findOneAndUpdate|findOneAndReplace|replaceOne|deleteOne|deleteMany|findOneAndDelete)$/,
  immutable,
);
auditSchema.pre('deleteOne', { document: true, query: false }, function () {
  throw new Error('Auditní záznamy nelze upravovat ani mazat.');
});
auditSchema.pre('save', function () {
  if (!this.isNew) throw new Error('Auditní záznamy nelze upravovat ani mazat.');
});

export type AuditLog = InferSchemaType<typeof auditSchema>;
export const AuditLogModel = model('AuditLog', auditSchema);
