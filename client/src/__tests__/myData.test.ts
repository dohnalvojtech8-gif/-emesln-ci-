import { describe, expect, it } from 'vitest';
import { fileNames, myDataDocument, type MyData } from '../export/myData';

const data = {
  exported_at: '2026-12-22T15:00:00Z',
  profile: { first_name: 'Petr' },
  household: { name: 'Novákovi' },
  members: [{ user_id: 'p', first_name: 'Petr', last_name: 'Novák' }],
  categories: [{ id: 'k', name: 'Energie' }],
  accounts: [],
  transactions: [{ id: 't', title: 'Elektřina', type: 'expense', status: 'done', category_id: 'k', amount: 300000, currency: 'CZK', occurred_on: '2026-12-20', due_on: null, household_id: 'd', note: '' }],
  transaction_shares: [
    { transaction_id: 't', user_id: 'p', amount: 150000 },
    { transaction_id: 't', user_id: 'x', amount: 150000 },
  ],
} as unknown as MyData;

describe('export vlastních dat', () => {
  it('převede kódy na čitelný text a prázdné listy vynechá', () => {
    const doc = myDataDocument(data);
    expect(doc.tables.map((t) => t.name)).toEqual(['Pohyby', 'Podíly členů']);
    expect(doc.tables[0]!.rows[0]).toEqual(['2026-12-20', '', 'Elektřina', 'Výdaj', 'Energie', 300000, 'CZK', 'Provedeno', 'Společné', '', '', '']);
    expect(doc.tables[1]!.rows.map((r) => r[1])).toEqual(['Petr Novák', 'Bývalý člen']);
  });
  it('názvy souborů jsou bezpečné a neopakují se', () => {
    const names = fileNames([
      { id: '1', title: 'Účtenka', path: 'u/a.jpg' },
      { id: '2', title: 'účtenka', path: 'u/b.jpg' },
      { id: '3', title: '../../etc/heslo', path: 'u/c.pdf' },
      { id: '4', title: '...', path: 'u/d.txt' },
    ]);
    expect([...names.values()]).toEqual(['Účtenka.jpg', 'účtenka (2).jpg', 'etc heslo.pdf', 'soubor.txt']);
  });
});
