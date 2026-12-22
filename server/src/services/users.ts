import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { conflict } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { ProfileModel } from '../models/Profile.js';
import { UserModel } from '../models/User.js';
import { audit } from './audit.js';

export const PASSWORD_MIN = 10;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Heslo musí mít alespoň ${PASSWORD_MIN} znaků.`)
  .max(200, 'Heslo je příliš dlouhé.');

const BCRYPT_ROUNDS = 12;
export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_ROUNDS);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

export const newMemberSchema = z.object({
  email: z.email('Neplatný e-mail.').max(200),
  password: passwordSchema,
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  nickname: z.string().trim().max(40).default(''),
  accent: z.enum(['gold', 'blue', 'violet', 'green']).optional(),
});

const ACCENTS = ['gold', 'blue', 'violet', 'green'] as const;

/** Založí člena domácnosti (účet + profil). Počet členů je omezen konfigurací. */
export async function createMember(input: z.input<typeof newMemberSchema>, maxMembers: number) {
  const data = parse(newMemberSchema, input);
  const count = await UserModel.countDocuments({ active: true });
  if (count >= maxMembers) throw conflict(`Domácnost už má maximální počet členů (${maxMembers}).`);
  if (await UserModel.exists({ email: data.email.toLowerCase() })) throw conflict('Účet s tímto e-mailem už existuje.');

  const user = await UserModel.create({ email: data.email, passwordHash: await hashPassword(data.password) });
  try {
    const profile = await ProfileModel.create({
      userId: user._id,
      firstName: data.firstName,
      lastName: data.lastName,
      nickname: data.nickname,
      accent: data.accent ?? ACCENTS[count % ACCENTS.length],
    });
    await audit({
      userId: user._id,
      operation: 'create',
      entityType: 'user',
      entityId: user._id,
      scope: 'shared',
      summary: `Nový člen domácnosti: ${profile.firstName} ${profile.lastName}`,
      after: { email: user.email, firstName: profile.firstName, lastName: profile.lastName, nickname: profile.nickname },
    });
    return { user, profile };
  } catch (err) {
    await UserModel.deleteOne({ _id: user._id });
    throw err;
  }
}
