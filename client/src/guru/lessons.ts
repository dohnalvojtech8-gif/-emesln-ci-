import type { MyGuruFacts } from '../api/guru';

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  text: string[];
  /** Co si z lekce odnést, jedním krokem. */
  step: string;
  /** Důvod, proč se hodí právě teď; null = obecná lekce. */
  reason: (f: MyGuruFacts) => string | null;
}

export const LESSONS: Lesson[] = [
  {
    id: 'nepravidelne-prijmy',
    title: 'Jak plánovat s nepravidelným příjmem',
    minutes: 2,
    text: [
      'Když příjem kolísá, průměr klame. Jeden silný měsíc ho zvedne, ale nájem se platí i v tom slabém.',
      'Základní výdaje si proto nastav podle slabších měsíců. Všechno, co přijde navíc, rozděl: část do rezervy, část na větší nákupy a zbytek na radost.',
      'Pomáhá posílat si pravidelnou „výplatu“ ze silnějších měsíců do slabších. Peníze pak kolísají na spořicím účtu, ne v tvém životě.',
    ],
    step: 'Podívej se v rozboru na svůj opatrně počítaný příjem a porovnej ho s běžným měsícem výdajů.',
    reason: ({ money: m }) => (m.stability === 'varying' || m.stability === 'irregular' ? 'Tvoje příjmy se mezi měsíci hodně mění.' : null),
  },
  {
    id: 'rezerva',
    title: 'Rezerva: kolik a kde začít',
    minutes: 2,
    text: [
      'Rezerva jsou peníze na věci, které nejde naplánovat: rozbitá pračka, výpadek příjmu, oprava auta.',
      'Často se doporučují tři měsíce běžných výdajů. Nejde o částku, kterou musíš mít hned. I první tisíc znamená, že menší nečekaný výdaj nezaplatíš z půjčky.',
      'Drž ji zvlášť od peněz na běžné utrácení. Když ji použiješ, je to v pořádku, od toho je. Potom ji zase doplň.',
    ],
    step: 'Založ si cíl Rezerva a pošli na něj první částku hned po příjmu.',
    reason: ({ money: m }) => (m.accounts > 0 && m.month_expense > 0 && m.balance + m.savings < 3 * m.month_expense ? 'Peníze na účtech nepokryjí tři měsíce výdajů.' : null),
  },
  {
    id: 'drobne-nakupy',
    title: 'Malé nákupy, velký součet',
    minutes: 1,
    text: [
      'Káva za 60 Kč je maličkost. Každý pracovní den je to ale přes 1 200 Kč za měsíc.',
      'Nejde o to všechno si odepřít. Vyber si drobnosti, které ti opravdu dělají radost, a ty ostatní vynech.',
      'Funguje jednoduché pravidlo: s neplánovaným nákupem počkej do druhého dne.',
    ],
    step: 'Jeden týden zapisuj každý drobný nákup hned a v neděli se podívej na součet.',
    reason: ({ small: s }) => ((s.records ?? 0) >= 12 ? `Měsíčně máš asi ${s.records} nákupů do 300 Kč.` : null),
  },
  {
    id: 'predplatne',
    title: 'Předplatné, o kterém nevíš',
    minutes: 1,
    text: [
      'Předplatné je pohodlné právě proto, že se strhává samo. Proto se na něj také snadno zapomene.',
      'Přepočítej si ho na rok. 199 Kč měsíčně je 2 388 Kč ročně a to už je částka, o které stojí za to rozhodnout.',
      'Nemusíš rušit všechno. Některé služby jde střídat: měsíc jednu, měsíc druhou.',
    ],
    step: 'Zapiš všechna předplatná do pravidelných plateb a u každého si odpověz, kdy bylo naposledy potřeba.',
    reason: ({ recurring }) => (recurring.length >= 4 ? `Máš ${recurring.length} pravidelných plateb.` : null),
  },
  {
    id: 'rozdeleni-prijmu',
    title: 'Jak si rozdělit příjem',
    minutes: 2,
    text: [
      'Příjem se rozděluje nejlíp v den, kdy přijde. Nejdřív povinné platby, potom rezerva a cíle, a teprve zbytek je na utrácení.',
      'Jako první odhad se používá rozdělení 50, 30 a 20: polovina na nutné výdaje, třicet procent na to, co chceš, a dvacet na rezervu a dluhy.',
      'U vyššího nájmu nebo nižšího příjmu ta čísla nevyjdou a není to chyba. Důležité je pořadí, ne přesná procenta.',
    ],
    step: 'Podívej se, kolik ti zbývá bezpečně volných peněz, a rozděl jen tuhle částku.',
    reason: ({ months }) => {
      const whole = months.filter((m) => m.whole).slice(-3);
      const minus = whole.filter((m) => m.expense > m.income).length;
      return minus >= 2 ? `Ve ${minus} z posledních ${whole.length} měsíců byly výdaje vyšší než příjmy.` : null;
    },
  },
  {
    id: 'splaceni',
    title: 'Jak se zbavit dluhů rozumně',
    minutes: 2,
    text: [
      'Nejdřív si dluhy sepiš: komu, kolik a do kdy. Přednost má to, co je po splatnosti, protože tam přibývají poplatky.',
      'Pak zaplať u všech aspoň minimum a co zbude, pošli na jeden vybraný. Nejlevnější cesta je začít tím s nejvyšším úrokem. Když potřebuješ rychle vidět výsledek, začni nejmenším.',
      'Když splátka nevychází, ozvi se věřiteli dřív, než ji vynecháš. Domluva předem bývá snazší.',
    ],
    step: 'Zapiš si všechny dluhy do půjček, ať guru počítá i s jejich splatností.',
    reason: ({ debts }) => (debts.left > 0 ? 'Máš zapsaný dluh, který ještě splácíš.' : null),
  },
];
