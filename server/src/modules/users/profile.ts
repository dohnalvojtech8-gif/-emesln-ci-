import type { Types } from 'mongoose';
import { notFound } from '../../lib/errors.js';
import { PROFILE_SECTIONS, ProfileModel, type ProfileSection } from '../../models/Profile.js';
import { UserModel } from '../../models/User.js';
import { canView, type Visibility } from '../../services/visibility.js';

interface SharingSetting {
  visibility: Visibility;
  allowedUserIds: string[];
}

function sharingOf(profile: { sharing?: unknown }): Record<ProfileSection, SharingSetting> {
  const raw = (profile.sharing ?? {}) as Record<string, { visibility?: Visibility; allowedUserIds?: unknown[] } | undefined>;
  return Object.fromEntries(
    PROFILE_SECTIONS.map((s) => [
      s,
      {
        visibility: raw[s]?.visibility ?? 'private',
        allowedUserIds: (raw[s]?.allowedUserIds ?? []).map(String),
      },
    ]),
  ) as Record<ProfileSection, SharingSetting>;
}

/** Úplný vlastní profil přihlášeného uživatele. */
export async function getOwnProfile(userId: Types.ObjectId | string) {
  const [user, profile] = await Promise.all([
    UserModel.findById(userId).lean(),
    ProfileModel.findOne({ userId }).lean(),
  ]);
  if (!user || !profile) throw notFound('Profil nebyl nalezen.');
  return {
    id: String(user._id),
    email: user.email,
    firstName: profile.firstName,
    lastName: profile.lastName,
    nickname: profile.nickname,
    bio: profile.bio,
    accent: profile.accent,
    hasAvatar: Boolean(profile.avatarFileId),
    settings: profile.settings,
    sharing: sharingOf(profile),
    memberSince: user.createdAt,
  };
}

/**
 * Profil člena z pohledu jiného člena. Vrací jen sekce, které vlastník
 * sdílí s prohlížejícím (kontrola na serveru, specifikace 2.1 a 2.2).
 */
export async function getMemberProfile(viewerId: Types.ObjectId, memberId: Types.ObjectId) {
  const [user, profile] = await Promise.all([
    UserModel.findOne({ _id: memberId, active: true }).lean(),
    ProfileModel.findOne({ userId: memberId }).lean(),
  ]);
  if (!user || !profile) throw notFound('Člen nebyl nalezen.');
  const sharing = sharingOf(profile);
  const visibleSections = PROFILE_SECTIONS.filter((s) =>
    canView({ ownerId: memberId, visibility: sharing[s].visibility, allowedUserIds: sharing[s].allowedUserIds.map((id) => id as unknown as Types.ObjectId) }, viewerId),
  );
  const isSelf = String(viewerId) === String(memberId);
  return {
    id: String(user._id),
    firstName: profile.firstName,
    lastName: profile.lastName,
    nickname: profile.nickname,
    accent: profile.accent,
    hasAvatar: Boolean(profile.avatarFileId),
    isSelf,
    visibleSections,
    overview: visibleSections.includes('overview') ? { bio: profile.bio, memberSince: user.createdAt } : null,
  };
}
