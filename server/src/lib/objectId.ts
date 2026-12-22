import { Types } from 'mongoose';
import { z } from 'zod';
import { notFound } from './errors.js';

export const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, 'Neplatné ID.');

export function toObjectId(id: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id) || !/^[a-f\d]{24}$/i.test(id)) throw notFound();
  return new Types.ObjectId(id);
}
