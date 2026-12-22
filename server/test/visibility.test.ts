import mongoose, { Schema, Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { canEdit, canManage, canView, visibilityPlugin, visibleTo, type VisibilityFields } from '../src/services/visibility.js';
import { resetDb, setupDb, teardownDb } from './helpers.js';

const noteSchema = new Schema<{ title: string } & VisibilityFields>({ title: String });
noteSchema.plugin(visibilityPlugin);
const Note = mongoose.model('TestNote', noteSchema);

beforeAll(setupDb);
afterAll(teardownDb);
beforeEach(resetDb);

const [a, b, c] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];

describe('viditelnost záznamů', () => {
  beforeEach(async () => {
    await Note.create([
      { title: 'společné', ownerId: a, visibility: 'shared' },
      { title: 'soukromé A', ownerId: a, visibility: 'private' },
      { title: 'vybrané A→B', ownerId: a, visibility: 'selected', allowedUserIds: [b] },
      { title: 'soukromé C', ownerId: c, visibility: 'private' },
    ]);
  });

  const titlesFor = async (u: Types.ObjectId) =>
    (await Note.find(visibleTo(u)).lean()).map((n) => (n as { title: string }).title).sort();

  it('vlastník vidí vše své + společné', async () => {
    expect(await titlesFor(a)).toEqual(['soukromé A', 'společné', 'vybrané A→B']);
  });
  it('vybraný člen vidí sdílený záznam, ostatní ne', async () => {
    expect(await titlesFor(b)).toEqual(['společné', 'vybrané A→B']);
  });
  it('soukromé záznamy cizích členů nejsou vidět', async () => {
    expect(await titlesFor(c)).toEqual(['soukromé C', 'společné']);
  });
  it('přímý dotaz na ID cizího soukromého záznamu nic nevrátí', async () => {
    const secret = await Note.findOne({ title: 'soukromé A' });
    expect(await Note.findOne({ _id: secret!._id, ...visibleTo(c) })).toBeNull();
  });

  it('canView / canEdit / canManage', () => {
    const shared = { ownerId: a, visibility: 'shared' as const, allowedUserIds: [] };
    const selected = { ownerId: a, visibility: 'selected' as const, allowedUserIds: [b] };
    const priv = { ownerId: a, visibility: 'private' as const, allowedUserIds: [] };
    expect(canView(shared, c)).toBe(true);
    expect(canView(selected, b)).toBe(true);
    expect(canView(selected, c)).toBe(false);
    expect(canView(priv, b)).toBe(false);
    expect(canEdit(shared, c)).toBe(true);
    expect(canEdit(selected, b)).toBe(false);
    expect(canManage(shared, c)).toBe(false);
    expect(canManage(shared, a)).toBe(true);
  });
});
