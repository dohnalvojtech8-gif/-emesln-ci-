import { useState } from 'react';
import type { RepeatUnit } from '../api/finance';
import { FormField } from '../components';

const PRESETS: { value: string; label: string; unit: RepeatUnit; every: number }[] = [
  { value: 'month1', label: 'Každý měsíc', unit: 'month', every: 1 },
  { value: 'week1', label: 'Každý týden', unit: 'week', every: 1 },
  { value: 'week2', label: 'Každé 2 týdny', unit: 'week', every: 2 },
  { value: 'month3', label: 'Každé 3 měsíce', unit: 'month', every: 3 },
  { value: 'month6', label: 'Každých 6 měsíců', unit: 'month', every: 6 },
  { value: 'year1', label: 'Každý rok', unit: 'year', every: 1 },
];
const UNITS: Record<RepeatUnit, string> = { day: 'dní', week: 'týdnů', month: 'měsíců', year: 'let' };

export function repeatLabel(unit: string, every: number): string {
  return PRESETS.find((p) => p.unit === unit && p.every === every)?.label ?? (every === 1 ? 'Každý den' : `Jednou za ${every} ${UNITS[unit as RepeatUnit]}`);
}

export const EVERY_ERROR = 'Opakování zadej jako číslo od 1 do 365.';
export function parseEvery(text: string): number | null {
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 365 ? n : null;
}

/** Jak často se něco opakuje. S `optional` jde vybrat i „Neopakuje se“ (jednotka je pak null). */
export function RepeatField<U extends RepeatUnit | null>({ unit, every, onChange, optional }: { unit: U; every: string; onChange: (unit: U, every: string) => void; optional?: null extends U ? boolean : never }) {
  const presets = optional ? [{ value: 'day1', label: 'Každý den', unit: 'day' as const, every: 1 }, ...PRESETS] : PRESETS;
  const preset = unit === null ? 'none' : (presets.find((p) => p.unit === unit && String(p.every) === every)?.value ?? 'custom');
  const [custom, setCustom] = useState(preset === 'custom');
  return (
    <>
      <FormField
        as="select"
        label={optional ? 'Opakování' : 'Jak často'}
        value={custom ? 'custom' : preset}
        onChange={(e) => {
          const p = presets.find((x) => x.value === e.target.value);
          setCustom(e.target.value === 'custom');
          if (p) onChange(p.unit as U, String(p.every));
          else if (e.target.value === 'none') onChange(null as U, '1');
          else if (unit === null) onChange('week' as U, '1');
        }}
      >
        {optional && <option value="none">Neopakuje se</option>}
        {presets.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
        <option value="custom">Vlastní opakování</option>
      </FormField>
      {custom && (
        <div className="nd-form__pair">
          <FormField label="Jednou za" inputMode="numeric" value={every} onChange={(e) => onChange(unit, e.target.value)} />
          <FormField as="select" label="Jednotka" value={unit ?? 'week'} onChange={(e) => onChange(e.target.value as U, every)}>
            {(Object.keys(UNITS) as RepeatUnit[]).map((u) => (
              <option key={u} value={u}>
                {UNITS[u]}
              </option>
            ))}
          </FormField>
        </div>
      )}
    </>
  );
}
