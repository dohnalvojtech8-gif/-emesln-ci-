import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { parse } from '../../lib/validate.js';
import { authOf } from '../../middleware/auth.js';
import { AuditLogModel } from '../../models/AuditLog.js';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  scope: z.enum(['all', 'shared', 'private']).default('all'),
  entityType: z.string().max(40).optional(),
});

export function auditRoutes() {
  const router = Router();

  /** Historie změn: společné události + soukromá historie přihlášeného uživatele. */
  router.get('/', async (req, res) => {
    const { userId } = authOf(req);
    const q = parse(querySchema, req.query);
    const me = new Types.ObjectId(String(userId));
    const scopeFilter =
      q.scope === 'shared'
        ? { scope: 'shared' as const }
        : q.scope === 'private'
          ? { scope: 'private' as const, userId: me }
          : { $or: [{ scope: 'shared' as const }, { scope: 'private' as const, userId: me }] };
    const filter = { ...scopeFilter, ...(q.entityType ? { entityType: q.entityType } : {}) };
    const [items, total] = await Promise.all([
      AuditLogModel.find(filter)
        .sort({ at: -1, _id: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      AuditLogModel.countDocuments(filter),
    ]);
    res.json({
      items: items.map((i) => ({
        eventId: i.eventId,
        userId: String(i.userId),
        at: i.at,
        operation: i.operation,
        entityType: i.entityType,
        entityId: i.entityId,
        scope: i.scope,
        summary: i.summary,
        before: i.before,
        after: i.after,
      })),
      page: q.page,
      limit: q.limit,
      total,
    });
  });

  return router;
}
