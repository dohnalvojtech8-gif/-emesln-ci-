/** Hezké dílky osy: 1, 2, 2,5 nebo 5 krát mocnina deseti, vždy v celých korunách. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === 0 && max === 0) return [0, 10000];
  const raw = (max - min || Math.abs(max)) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(100, [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw * 0.999)!);
  const from = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = from; ; v += step) {
    ticks.push(v);
    if (v >= max) return ticks;
  }
}

const compact = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });
/** Popisek osy: „500“, „12 tis.“, „1,5 mil.“. */
export function axisLabel(amount: number, top: number): string {
  const crowns = amount / 100;
  if (top >= 1e8) return amount ? `${compact.format(crowns / 1e6)} mil.` : '0';
  if (top >= 1e6) return amount ? `${compact.format(crowns / 1e3)} tis.` : '0';
  return compact.format(crowns);
}

/** Které popisky vodorovné osy ukázat, aby se nepřekrývaly. */
export const everyNth = (length: number, width: number, labelWidth: number) => Math.max(1, Math.ceil(length / Math.max(1, Math.floor(width / labelWidth))));
