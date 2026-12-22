import { createHash, randomBytes } from 'node:crypto';
import type { Types } from 'mongoose';
import { SessionModel } from '../models/Session.js';
import { UserModel } from '../models/User.js';

export const SESSION_COOKIE = 'nd_session';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(
  userId: Types.ObjectId,
  ttlDays: number,
  meta: { userAgent?: string; ip?: string } = {},
) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  await SessionModel.create({
    tokenHash: hashToken(token),
    userId,
    expiresAt,
    userAgent: (meta.userAgent ?? '').slice(0, 300),
    ip: meta.ip ?? '',
  });
  return { token, expiresAt };
}

/** Ověří token relace a vrátí aktivního uživatele, nebo null. */
export async function resolveSession(token: string | undefined) {
  if (!token) return null;
  const session = await SessionModel.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const user = await UserModel.findOne({ _id: session.userId, active: true });
  if (!user) return null;
  // lastSeenAt aktualizujeme nejvýše jednou za minutu, abychom zbytečně nezatěžovali DB.
  if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
    await SessionModel.updateOne({ _id: session._id }, { lastSeenAt: new Date() });
  }
  return { session, user };
}

export async function destroySession(token: string | undefined) {
  if (!token) return;
  await SessionModel.deleteOne({ tokenHash: hashToken(token) });
}

export async function destroyOtherSessions(userId: Types.ObjectId, keepToken?: string) {
  const filter: Record<string, unknown> = { userId };
  if (keepToken) filter.tokenHash = { $ne: hashToken(keepToken) };
  await SessionModel.deleteMany(filter);
}
