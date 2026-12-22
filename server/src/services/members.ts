import { Types } from 'mongoose';
import { ProfileModel } from '../models/Profile.js';
import { UserModel } from '../models/User.js';

/** Veřejně viditelné údaje člena domácnosti (bez citlivých nastavení). */
export async function listMembers() {
  const users = await UserModel.find({ active: true }).sort({ createdAt: 1 }).lean();
  const profiles = await ProfileModel.find({ userId: { $in: users.map((u) => u._id) } }).lean();
  const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
  return users.map((u) => {
    const p = byUser.get(String(u._id));
    return {
      id: String(u._id),
      firstName: p?.firstName ?? '',
      lastName: p?.lastName ?? '',
      nickname: p?.nickname ?? '',
      accent: p?.accent ?? 'gold',
      hasAvatar: Boolean(p?.avatarFileId),
    };
  });
}

export async function isMember(userId: string): Promise<boolean> {
  if (!Types.ObjectId.isValid(userId)) return false;
  return Boolean(await UserModel.exists({ _id: userId, active: true }));
}
