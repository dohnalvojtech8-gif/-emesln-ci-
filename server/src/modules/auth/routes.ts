import { Router, type CookieOptions } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Config } from '../../config.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { parse } from '../../lib/validate.js';
import { authOf, requireAuth } from '../../middleware/auth.js';
import { UserModel } from '../../models/User.js';
import { audit } from '../../services/audit.js';
import { createSession, destroyOtherSessions, destroySession, SESSION_COOKIE } from '../../services/sessions.js';
import { hashPassword, passwordSchema, verifyPassword } from '../../services/users.js';
import { getOwnProfile } from '../users/profile.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().max(200),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().max(200),
  newPassword: passwordSchema,
});

// Hash pro porovnání u neexistujícího účtu – útočník nepozná podle doby odezvy, zda e-mail existuje.
const DUMMY_HASH = '$2b$12$yUcHkagfndSlNRQepuzge.WdqwKl71A9mLYlBr/WRNVyPCUI08Snm';

export function authRoutes(config: Config) {
  const router = Router();
  const cookieOptions = (expires?: Date): CookieOptions => ({
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(expires ? { expires } : {}),
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.NODE_ENV === 'test' ? 1000 : 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Příliš mnoho pokusů o přihlášení. Zkuste to za chvíli.' } },
  });

  router.post('/login', loginLimiter, async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const user = await UserModel.findOne({ email, active: true }).select('+passwordHash');
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw unauthorized('Nesprávný e-mail nebo heslo.');

    const { token, expiresAt } = await createSession(user._id, config.SESSION_TTL_DAYS, {
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });
    await UserModel.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
    await audit({ userId: user._id, operation: 'login', entityType: 'session', entityId: user._id, scope: 'private', summary: 'Přihlášení' });
    res.cookie(SESSION_COOKIE, token, cookieOptions(expiresAt));
    res.json({ user: await getOwnProfile(user._id) });
  });

  router.post('/logout', async (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
    await destroySession(token);
    res.clearCookie(SESSION_COOKIE, cookieOptions());
    res.status(204).end();
  });

  router.get('/me', requireAuth, async (req, res) => {
    res.json({ user: await getOwnProfile(authOf(req).userId) });
  });

  router.post('/password', requireAuth, async (req, res) => {
    const { userId, sessionToken } = authOf(req);
    const { currentPassword, newPassword } = parse(passwordChangeSchema, req.body);
    const user = await UserModel.findById(userId).select('+passwordHash');
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
      throw badRequest('Současné heslo není správné.');
    }
    user.passwordHash = await hashPassword(newPassword);
    user.passwordChangedAt = new Date();
    await user.save();
    // Po změně hesla odhlásíme všechna ostatní zařízení.
    await destroyOtherSessions(userId, sessionToken);
    await audit({ userId, operation: 'password_change', entityType: 'user', entityId: userId, scope: 'private', summary: 'Změna hesla' });
    res.status(204).end();
  });

  return router;
}
