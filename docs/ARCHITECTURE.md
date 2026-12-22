# Architektura

```
client/                React + TS PWA (Vite)
  src/api/             dotazy do databáze, převod na typy aplikace, české chybové zprávy
  src/auth/            přihlášení a aktuální uživatel
  src/components/      design systém
  src/layout/          rozložení a navigace
  src/pages/           obrazovky
supabase/
  migrations/          schéma, pravidla přístupu, triggery a funkce
  tests/               testy pravidel proti skutečnému PostgreSQL
```

Klient mluví přímo se Supabase veřejným klíčem. **O každém přístupu rozhoduje databáze**, takže
pravidla platí i pro požadavek poslaný mimo aplikaci.

## Oprávnění

- Každá tabulka má zapnuté RLS a `authenticated` dostává jen ta práva a sloupce, která potřebuje.
  Nepřihlášený nemá přístup k ničemu.
- Pomocné funkce jsou ve schématu `private`, které API nevystavuje.
- Viditelnost záznamu: `private` (vlastník), `selected` (vyjmenovaní členové), `shared` (domácnost).
  Pravidlo je na jednom místě, ve funkci `private.can_view`.
- **Správce domácnosti nemá výjimku pro soukromá data ostatních.** Spravuje jen členství, pozvánky a název.
- Operace, které mění víc záznamů najednou, jsou databázové funkce (`create_household`,
  `accept_invitation` a další), aby proběhly celé, nebo vůbec.
- Kód pozvánky se ukáže jednou; v databázi je jen jeho otisk, platí 7 dní a jen pro ověřený e-mail.
- Kdo záznam uvidí, určuje jen jeho vlastník (`private.assert_audience`). Správce, plátce ani odpovědný člen ho nemůže ukázat dalším, smí jen přizvat účastníka nebo toho, kdo se podílí.
- `supabase/tests/prava.test.ts` naplní všechny tabulky a každým účtem přečte a zkusí změnit úplně všechno. Nová tabulka se zkouší sama, novou funkci je potřeba do testu doplnit.

## Historie změn

Záznamy do `audit_log` píšou triggery, klient je nemůže obejít, upravit ani smazat.
Soukromé změny (`scope = private`) vidí jen jejich autor.

## Živá synchronizace

Dva soukromé kanály: `household:<id>` a `user:<id>`. Nesou jen signál, že se něco změnilo.
Data si klient načte znovu, a tím projde pravidly přístupu.

## Soubory

Profilové fotky jsou v soukromém úložišti `avatars`, zmenšené na 512 px. Zobrazují se dočasnými odkazy.

Fotky, účtenky a dokumenty popisuje tabulka `files`, samotné soubory jsou v úložišti `files`. Příloha záznamu (`entity_type`, `entity_id`) se řídí viditelností záznamu (`private.can_view_entity`), samostatný dokument má vlastní. Fotky se před nahráním zmenší, soubor smí mít 15 MB, video v chatu 50 MB.

## Finance

- Částky jsou celá čísla v haléřích (`bigint`), v klientovi je čte a zobrazuje `lib/money.ts`.
- Osobní záznam nemá `household_id` a zapisuje se přímo pod RLS. Společný ho má, nikdy není soukromý a mění ho jen funkce v databázi (`save_shared_expense`, `add_contribution`, `pay_shared_expense`, `propose_recurring`…), které hlídají součet podílů a schválení.
- Společný výdaj a příspěvek člena jsou dva záznamy. Domácnost počítá výdaje (`bucket = 'expense'`), člen své příspěvky (`bucket = 'contribution'`). Převody, půjčky a splátky mají `bucket = 'none'`.
- Měsíc, do kterého výdaj patří, určuje `period` (splatnost, jinak datum pohybu). Skutečná čísla berou jen `status = 'done'`.
- Nic se nemaže: `cancel_transaction` záznam stornuje a historie ho drží dál.
- Pravidelné platby připravuje `ensure_planned()` na 45 dní dopředu při otevření aplikace; unikátní dvojice platba a termín brání zdvojení.

## Plánování

- `calendar_items(od, do)` skládá kalendář z událostí, plateb, pravidelných plateb, cílů a dokumentů. Nic se nekopíruje; co si uživatel nechce promítat, skryje klient podle `user_settings.calendar_hidden`.
- Opakovaná událost je jeden řádek s pravidlem. `change_event` upraví jeden termín, tento a další, nebo budoucí sérii: původní sérii ukončí a založí novou, takže minulé termíny zůstávají, jak byly.
- Upozornění zapisují jen triggery a `make_reminders` v databázi. Unikátní `key` brání zdvojení. Aplikace volá `ensure_reminders()` při otevření a každých pět minut.
- Systémové oznámení ukáže aplikace, dokud běží aspoň na pozadí. Oznámení do zavřené aplikace potřebuje odesílač na serveru; service worker (`public/push-sw.js`) je na něj připravený.
- Vklady na cíl (`goal_entries`) nejsou výdaje a do výdajů se nepočítají.

## Nákupy a evidence

- Domácnost má jeden otevřený společný seznam a každý člen jeden soukromý (`open_list`). `finish_purchase` z něj udělá nákup: založí výdaj, podíly a už přijaté příspěvky v jedné transakci a nekoupené položky nechá na novém seznamu. `cancel_purchase` stornuje obojí.
- Návrhy (`shopping_suggestions`) počítá databáze jen z dřívějších nákupů: jak často se produkt kupuje, kdy naposledy a za kolik.
- Produkt z fotky rozpoznává zařízení uživatele (`shopping/recognize.ts`, MediaPipe, modely v `client/public/models`). Fotka se neodesílá. Domácnost si do `product_prints` ukládá jen číselný otisk potvrzeného produktu, aby ho příště poznala. Řeč na text převádí služba prohlížeče nebo telefonu.
- Účtenka je příloha výdaje, aby byla vidět ve financích i v dokumentech.
- Oprava může mít věc z majetku a výdaj; do kalendáře se promítá termínem. Prodej nebo vyřazení věci ji z evidence nemaže.

## Přehledy

- Všechny součty počítá databáze nad jednou funkcí `private.flows`, která rozhoduje, co do osobního a co do společného přehledu patří. `report` vrací celý přehled období, `report_records` tytéž pohyby po stránkách, takže číslo a seznam za ním vždy sedí.
- Funkce běží s právy uživatele. Výjimka je `member_report`: cizí osobní statistiky vydá jen se souhlasem (část Finance ve Viditelnosti údajů) a jen součty bez názvů.
- Rozběhnuté období se porovnává se stejně dlouhým začátkem minulého (`beforeOf`), ne s celým.
- Grafy jsou vlastní komponenty v `client/src/charts`. Každý sloupec, bod i pruh vede na záznamy (`recordsLink`) a má tabulku.
- Export vzniká v zařízení (`client/src/export`): CSV, XLSX a PDF z dat, která uživatel smí vidět.

## Finanční guru

- Čísla počítá databáze (`20261222190000_guru.sql`), klient z nich v `client/src/guru` jen skládá skóre, doporučení a vysvětlení. Nic se nevymýšlí a odhad je vždy označený.
- Každý pohyb má druh (`private.guru_flows`): pravidelný, mimořádný nebo běžný výdaj; pravidelný, opakovaný nebo jednorázový příjem. Zařazení výdaje může uživatel opravit (`guru_marks`).
- Bezpečně volné peníze (`private.guru_money`) = zůstatek − blížící se platby − běžné výdaje do příštího příjmu − rezerva − peníze na cíle + co kryje spořicí účet. Nepřijaté příjmy se nepočítají.
- Kolísavý příjem se plánuje podle slabší poloviny měsíců, nikdy podle jednoho dobrého.
- Skóre bez aspoň dvou celých měsíců záznamů nemá číslo. Doporučení má vždy pět částí (zjištění, důvod, odhad, krok, jistota).
- Skutečná úspora (`guru_compare`) je jen rozdíl běžných výdajů za stejně dlouhou dobu.
- Úkoly vyhodnocuje server po skončení (`private.evaluate_tasks`), splnění s částkou si uživatel nemůže zapsat sám.
- Společný rozbor domácnosti používá jen společné záznamy, osobní rozbor vidí jen jeho vlastník.

## Chat

- Tři druhy konverzací (`20261222200000_chat.sql`): společná, soukromá dvojice a skupina. První dvě vznikají samy s členstvím v domácnosti a po odchodu člena mu zmizí, ostatním historie zůstane.
- O přístupu rozhoduje jen účast v konverzaci (`private.in_conversation`). Správce domácnosti nemá výjimku a soukromé zprávy nevidí ani přes přílohy, hledání, upozornění nebo historii změn.
- Zpráva s přílohami vzniká jedním voláním `send_message`; soubory klient nahraje předem do své složky a při neúspěchu je smaže.
- Odkaz na záznam nese jen jeho název a adresu. Kdo k záznamu nemá přístup, po otevření ho neuvidí.
- Na každou konverzaci je nejvýš jedno upozornění, vždy s poslední zprávou. Přečtením konverzace zmizí.
- „Píše…“ jde soukromým kanálem `chat:<id>` přímo mezi zařízeními a neukládá se.
- Ztlumení je osobní. Smazání zprávy odstraní její text i přílohy všem.

## Oznámení, zálohy a vlastní data

- Řádek v `notifications` probudí přes `pg_net` funkci `supabase/functions/push` (`20261222210000_dokonceni.sql`). Ta chvíli počká, vyzvedne si oznámení přes `claim_push` a pošle je zašifrovaná na zařízení. Co člen mezitím přečetl, ztlumil nebo má v tichých hodinách, neodejde.
- Funkci smí spustit jen databáze: v hlavičce posílá tajemství z `private.push_setup`. Tamtéž jsou i klíče VAPID, k tabulce se přes API nikdo nedostane.
- Zařízení patří přihlášenému účtu. Odhlášením se odpojí a zařízení, které služba hlásí jako zrušené, se smaže.
- `private.tick()` běží každých 5 minut a zakládá připomínky i pravidelné platby. `private.make_backup()` běží v noci. Postup obnovy je v [ZALOHY.md](ZALOHY.md).
- „Moje data“ sestavuje `export_my_data()`: osobní záznamy člena, společné záznamy domácnosti a jeho zprávy. Sdílené osobní záznamy ostatních nevrací.

## Přidání nového modulu

1. Migrace: tabulky, omezení, RLS, práva a trigger pro audit.
2. Testy v `supabase/tests`: vlastník, vybraný člen, ostatní členové, správce, cizí domácnost, nepřihlášený.
3. Dotazy v `client/src/api`, obrazovky z komponent `client/src/components`.
4. Položka v `client/src/layout/navigation.ts`, až je modul hotový.
