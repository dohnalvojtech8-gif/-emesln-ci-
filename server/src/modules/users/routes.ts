import { Router } from 'express';
import { z } from 'zod';
import { badRequest } from '../../lib/errors.js';
import { toObjectId } from '../../lib/objectId.js';
import { parse } from '../../lib/validate.js';
import { authOf } from '../../middleware/auth.js';
import { PROFILE_SECTIONS, ProfileModel } from '../../models/Profile.js';
import { audit, diff } from '../../services/audit.js';
import { isMember, listMembers } from '../../services/members.js';
import { visibilityInput } from '../../services/visibility.js';
import { getMemberProfile, getOwnProfile } from './profile.js';

const profileUpdateSchema = z
  .object({
    firstName: z.string().trim().min(1, 'Jméno je povinné.').max(60),
    lastName: z.string().trim().min(1, 'Příjmení je povinné.').max(60),
    nickname: z.string().trim().max(40),
    bio: z.string().trim().max(500),
    accent: z.enum(['gold', 'blue', 'violet', 'green']),
    settings: z
      .object({
      language: z.enum(['cs', 'en']),
      theme: z.enum(['midnight', 'emerald', 'luxury', 'clean']),
      timezone: z.string().refine((tz) => {
        try {
          new Intl.DateTimeFormat('cs', { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, 'Neznámé časové pásmo.'),
      })
      .partial()
      .strict(),
  })
  .partial()
  .strict();

const sharingUpdateSchema = z.object(
  Object.fromEntries(PROFILE_SECTIONS.map((s) => [s, visibilityInput.optional()])) as Record<
    (typeof PROFILE_SECTIONS)[number],
    z.ZodOptional<typeof visibilityInput>
  >,
).strict();

const PUBLIC_FIELDS = ['firstName', 'lastName', 'nickname', 'accent'] as const;

export function userRoutes() {
  const router = Router();

  router.get('/members', async (_req, res) => {
    res.json({ members: await listMembers() });
  });

  router.get('/members/:id', async (req, res) => {
    res.json({ profile: await getMemberProfile(authOf(req).userId, toObjectId(req.params.id)) });
  });

  router.get('/profile', async (req, res) => {
    res.json({ profile: await getOwnProfile(authOf(req).userId) });
  });

  router.patch('/profile', async (req, res) => {
    const { userId } = authOf(req);
    const update = parse(profileUpdateSchema, req.body);
    const profile = await ProfileModel.findOne({ userId });
    if (!profile) throw badRequest('Profil neexistuje.');

    const before = {
      firstName: profile.firstName,
      lastName: profile.lastName,
      nickname: profile.nickname,
      bio: profile.bio,
      accent: profile.accent,
      settings: { language: profile.settings?.language, timezone: profile.settings?.timezone, theme: profile.settings?.theme },
    };
    const { settings, ...rest } = update;
    profile.set(rest);
    // Nastavení ukládáme po jednotlivých klíčích, aby změna jednoho nepřepsala ostatní.
    for (const [key, value] of Object.entries(settings ?? {})) profile.set(`settings.${key}`, value);
    await profile.save();
    const after = {
      firstName: profile.firstName,
      lastName: profile.lastName,
      nickname: profile.nickname,
      bio: profile.bio,
      accent: profile.accent,
      settings: { language: profile.settings?.language, timezone: profile.settings?.timezone, theme: profile.settings?.theme },
    };

    const changes = diff(before, after);
    const publicKeys = Object.keys(changes.after).filter((k) => (PUBLIC_FIELDS as readonly string[]).includes(k));
    const privateKeys = Object.keys(changes.after).filter((k) => !publicKeys.includes(k));
    const pick = (obj: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map((k) => [k, obj[k]]));
    if (publicKeys.length) {
      await audit({
        userId,
        operation: 'update',
        entityType: 'profile',
        entityId: profile._id,
        scope: 'shared',
        summary: 'Úprava profilu',
        before: pick(changes.before, publicKeys),
        after: pick(changes.after, publicKeys),
      });
    }
    if (privateKeys.length) {
      await audit({
        userId,
        operation: 'update',
        entityType: 'profile',
        entityId: profile._id,
        scope: 'private',
        summary: 'Úprava osobních nastavení',
        before: pick(changes.before, privateKeys),
        after: pick(changes.after, privateKeys),
      });
    }
    res.json({ profile: await getOwnProfile(userId) });
  });

  router.put('/profile/sharing', async (req, res) => {
    const { userId } = authOf(req);
    const update = parse(sharingUpdateSchema, req.body);
    for (const setting of Object.values(update)) {
      for (const id of setting?.allowedUserIds ?? []) {
        if (id === String(userId) || !(await isMember(id))) throw badRequest('Vybrat lze jen ostatní členy domácnosti.');
      }
    }
    const profile = await ProfileModel.findOne({ userId });
    if (!profile) throw badRequest('Profil neexistuje.');
    const before = (await getOwnProfile(userId)).sharing;
    for (const [section, setting] of Object.entries(update)) {
      if (setting) profile.set(`sharing.${section}`, setting);
    }
    await profile.save();
    const own = await getOwnProfile(userId);
    const changes = diff(before as Record<string, unknown>, own.sharing as Record<string, unknown>);
    if (Object.keys(changes.after).length) {
      await audit({
        userId,
        operation: 'visibility_change',
        entityType: 'profile',
        entityId: profile._id,
        scope: 'private',
        summary: 'Změna sdílení profilu',
        before: changes.before,
        after: changes.after,
      });
    }
    res.json({ profile: own });
  });

  return router;
}
