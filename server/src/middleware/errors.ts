import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../lib/errors.js';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Neznámý požadavek.' } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  const status = (err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode;
  if (status && status >= 400 && status < 500) {
    // Např. chybný JSON v těle požadavku nebo příliš velké tělo.
    res.status(status).json({ error: { code: 'BAD_REQUEST', message: 'Neplatný požadavek.' } });
    return;
  }
  // Logování serverových chyb (specifikace 24).
  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Na serveru došlo k chybě. Zkuste to prosím znovu.' } });
}
