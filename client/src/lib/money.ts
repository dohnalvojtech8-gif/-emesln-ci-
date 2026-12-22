/** Částky se všude počítají v haléřích jako celá čísla, aby součty byly vždy přesné. */
const whole = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const symbol = (currency: string) => (currency === 'CZK' ? 'Kč' : currency);

/** „22 500 Kč“, haléře jen když nejsou nulové. */
export const formatMoney = (amount: number, currency = 'CZK') => `${formatAmount(amount)}\u00a0${symbol(currency)}`;
export const formatAmount = (amount: number) => (amount % 100 === 0 ? whole : cents).format(amount / 100);

/** Na celé koruny; pro odhady a průměry, kde by haléře předstíraly přesnost. */
export const roundMoney = (amount: number) => Math.round(amount / 100) * 100;

/** Hodnota do políčka: bez mezer, s čárkou. */
export const toInput = (amount: number | null | undefined) =>
  amount ? (amount % 100 === 0 ? String(amount / 100) : (amount / 100).toFixed(2).replace('.', ',')) : '';

/** Přečte „1 250,50“, „1250.5“ i „1.250“. Nesmysl nebo víc než dvě desetinná místa vrátí null. */
export function parseMoney(value: string): number | null {
  let s = value.replace(/[\s\u00a0\u202f]|kč/gi, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replaceAll('.', '');
  s = s.replace(',', '.');
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(s)) return null;
  const [crowns, rest = ''] = s.split('.');
  return Number(crowns) * 100 + Number(rest.padEnd(2, '0'));
}

/** Rozdělí částku podle vah tak, aby součet přesně seděl. U celých korun dělí po korunách. */
export function splitByWeight(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const unit = total % 100 === 0 && total / 100 >= weights.length ? 100 : 1;
  const exact = weights.map((w) => (total / unit) * (w / sum));
  const parts = exact.map((x) => Math.floor(x + 1e-9));
  let left = total / unit - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, rest: x - parts[i]! })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    parts[i]! += 1;
    left -= 1;
  }
  return parts.map((p) => p * unit);
}
