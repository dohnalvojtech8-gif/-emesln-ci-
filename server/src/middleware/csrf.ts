import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../lib/errors.js';

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'muj-domov';

/**
 * Ochrana proti CSRF: požadavky měnící data musí nést vlastní hlavičku.
 * Prohlížeč ji z cizí domény bez CORS povolení odeslat nedovolí.
 * Spolu se SameSite cookie to brání podvrženým požadavkům.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get(CSRF_HEADER) !== CSRF_VALUE) return next(forbidden('Chybí bezpečnostní hlavička požadavku.'));
  next();
}
