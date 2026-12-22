import { describe, expect, it } from 'vitest';
import type { CalendarItem } from '../api/calendar';
import { isQuiet } from '../api/notifications';
import { monthlyNeed } from '../goals/GoalCard';
import { byDay, monthWeeks, rangeOf, shift, timeLabel } from '../lib/calendar';

const item = (o: Partial<CalendarItem>): CalendarItem => ({ source: 'event', id: 'x', day: '2026-12-24', end_day: '2026-12-24', start_time: null, end_time: null, title: 'x', kind: 'event', amount: null, done: false, repeats: false, owner_id: null, visibility: 'shared', ...o });

describe('kalendář', () => {
  it('měsíc začíná pondělím a obsahuje všechny dny', () => {
    expect(rangeOf('mesic', '2026-12-10')).toEqual(['2026-11-30', '2027-01-03']);
    expect(monthWeeks('2027-02-15')).toHaveLength(4); // únor 2027 začíná v pondělí a má přesně čtyři týdny
    expect(monthWeeks('2026-08-01')).toHaveLength(6);
  });
  it('posun měsíce nepřeskočí krátký měsíc', () => {
    expect(shift('mesic', '2027-01-31', 1)).toBe('2027-02-28');
    expect(shift('mesic', '2027-03-31', -1)).toBe('2027-02-28');
    expect(shift('rok', '2028-02-29', 1)).toBe('2029-02-28');
    expect(shift('tyden', '2026-12-28', 1)).toBe('2027-01-04');
  });
  it('vícedenní událost je v každém dni a den je seřazený podle času', () => {
    const days = byDay([item({ id: 'b', start_time: '18:00:00' }), item({ id: 'a', start_time: '08:00:00' }), item({ id: 'c', day: '2026-12-20', end_day: '2026-12-25' })], '2026-12-21', '2026-12-27');
    expect(days.get('2026-12-24')!.map((i) => i.id)).toEqual(['c', 'a', 'b']);
    expect([...days.keys()].sort()).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
  });
  it('popis času', () => {
    expect(timeLabel(item({ start_time: '08:30:00', end_time: '09:15:00' }))).toBe('8:30 – 9:15');
    expect(timeLabel(item({ end_day: '2026-12-25', start_time: '20:00:00', end_time: '02:00:00' }), '2026-12-25')).toBe('do 2:00');
  });
});

it('tichý režim přes půlnoc', () => {
  const s = { quiet_from: '22:00:00', quiet_to: '07:00:00' };
  expect(isQuiet(s, new Date('2026-12-22T22:30:00Z'))).toBe(true); // 23:30 v Praze
  expect(isQuiet(s, new Date('2026-12-22T12:00:00Z'))).toBe(false);
  expect(isQuiet({ quiet_from: null, quiet_to: null })).toBe(false);
});

it('měsíční odkládání na cíl', () => {
  const g = { target: 60000_00, saved: 15000_00, deadline: '2027-06-22', status: 'active' };
  expect(monthlyNeed(g, '2026-12-22')).toEqual({ months: 6, amount: 7500_00 });
  expect(monthlyNeed({ ...g, saved: 60000_00 }, '2026-12-22')).toBeNull();
  expect(monthlyNeed({ ...g, deadline: '2026-12-01' }, '2026-12-22')).toBeNull();
});
