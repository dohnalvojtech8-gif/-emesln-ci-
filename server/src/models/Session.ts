import { Schema, model } from 'mongoose';

/**
 * Přihlašovací relace. V databázi se ukládá pouze SHA-256 otisk tokenu,
 * samotný token zná jen prohlížeč (httpOnly cookie).
 */
const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    expiresAt: { type: Date, required: true },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' },
    lastSeenAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'sessions' },
);
// MongoDB automaticky odstraní relace po vypršení.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel = model('Session', sessionSchema);
