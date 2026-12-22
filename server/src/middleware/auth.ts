import type { NextFunction, Request, Response } from 'express';
import type { Types } from 'mongoose';
import { unauthorized } from '../lib/errors.js';
import { resolveSession, SESSION_COOKIE } from '../services/sessions.js';

export interface AuthContext {
  userId: Types.ObjectId;
  sessionToken: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  const resolved = await resolveSession(token);
  if (!resolved || !token) return next(unauthorized());
  req.auth = { userId: resolved.user._id, sessionToken: token };
  next();
}

/** Pomocník pro handlery za `requireAuth`. */
export function authOf(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
