import { Schema, model, type InferSchemaType } from 'mongoose';
import { VISIBILITIES } from '../services/visibility.js';

/** Sekce osobního profilu, jejichž sdílení si uživatel řídí sám (specifikace 2.2). */
export const PROFILE_SECTIONS = [
  'overview',
  'finances',
  'assets',
  'loans',
  'goals',
  'documents',
  'tasks',
  'activity',
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

const sharingSchema = new Schema(
  {
    visibility: { type: String, enum: VISIBILITIES, default: 'private' },
    allowedUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
  },
  { _id: false },
);

const sharingDefinition = Object.fromEntries(
  PROFILE_SECTIONS.map((s) => [s, { type: sharingSchema, default: () => ({ visibility: s === 'overview' ? 'shared' : 'private' }) }]),
);

const profileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    firstName: { type: String, required: true, trim: true, maxlength: 60 },
    lastName: { type: String, required: true, trim: true, maxlength: 60 },
    nickname: { type: String, trim: true, maxlength: 40, default: '' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    /** Barva profilového indikátoru – jedna z barev design systému. */
    accent: { type: String, enum: ['gold', 'blue', 'violet', 'green'], default: 'gold' },
    avatarFileId: { type: Schema.Types.ObjectId, default: null },
    settings: {
      language: { type: String, enum: ['cs', 'en'], default: 'cs' },
      timezone: { type: String, default: 'Europe/Prague' },
      /** Vzhled aplikace (specifikace kap. 16) – každý uživatel si volí vlastní. */
      theme: { type: String, enum: ['midnight', 'emerald', 'luxury', 'clean'], default: 'midnight' },
    },
    sharing: sharingDefinition,
  },
  { timestamps: true, collection: 'profiles' },
);

export type Profile = InferSchemaType<typeof profileSchema>;
export const ProfileModel = model('Profile', profileSchema);
