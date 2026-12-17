# NÁŠ DOMOV – KOMPLETNÍ SPECIFIKACE APLIKACE

- **Verze:** 1.0
- **Typ:** Soukromý domácí informační a organizační systém
- **Počet uživatelů:** 3 bratři
- **Platformy:** Web, mobilní aplikace (PWA), počítač

## 1. Účel aplikace

NÁŠ DOMOV je soukromá aplikace určená pro tři bratry, která slouží ke společné správě domácnosti, osobních financí, společných nákladů, majetku, půjček, úkolů, nákupů, dokumentů a komunikace.

Cílem je mít všechny důležité informace na jednom místě a vždy vědět:

- Kdo co zaplatil.
- Kdo komu co dluží.
- Kdo si co půjčil.
- Kdo má jaké povinnosti.
- Co je potřeba koupit.
- Jaké jsou společné náklady.
- Jaké má každý vlastní finance a majetek.
- Co se v domácnosti změnilo.
- Jak se vyvíjí společné hospodaření.

Aplikace musí být skutečně funkční, databázově propojená a použitelná každodenně.

## 2. Uživatelské účty a profily

Systém bude obsahovat tři samostatné uživatelské účty.

Každý uživatel bude mít:

- Vlastní přihlašovací údaje.
- Jméno a příjmení.
- Přezdívku.
- Profilovou fotografii.
- Osobní nastavení.
- Vlastní finanční evidenci.
- Vlastní majetek.
- Vlastní dokumenty.
- Osobní poznámky.
- Osobní úkoly.
- Soukromé chaty.
- Osobní statistiky.

### 2.1 Viditelnost údajů

Každý záznam musí mít nastavení viditelnosti:

1. SPOLEČNÉ – vidí všichni tři členové.
2. SOUKROMÉ – vidí pouze vlastník.
3. VYBRANÉ – vlastník výslovně povolí přístup konkrétním členům.

Viditelnost musí být kontrolována na backendu, nikoliv pouze skrytím položek v uživatelském rozhraní.

### 2.2 Osobní profil

Každý profil bude obsahovat:

- Osobní přehled.
- Osobní příjmy a výdaje.
- Finanční zůstatky.
- Osobní majetek.
- Osobní půjčky.
- Osobní cíle.
- Dokumenty.
- Úkoly.
- Historii vlastních aktivit.

Uživatel může určit, které informace z profilu chce sdílet s ostatními.

## 3. Domovská stránka

Hlavní dashboard bude poskytovat souhrnný přehled celé domácnosti.

Zobrazovat bude:

- Společný finanční zůstatek.
- Osobní finanční zůstatek přihlášeného uživatele.
- Přehled všech tří členů.
- Společné měsíční příjmy.
- Společné měsíční výdaje.
- Aktuální rozpočet.
- Společné finanční cíle.
- Nevyřízené půjčky.
- Nevrácené věci.
- Nadcházející úkoly.
- Nejbližší události.
- Nákupní seznam.
- Poslední zprávy.
- Poslední společné aktivity.
- Upozornění.

Každá informační karta musí umožňovat otevření příslušného detailu.

Uživatel si bude moci nastavit vlastní pořadí a viditelnost dashboardových karet.

## 4. Finance

Finanční systém musí oddělovat společné finance od osobních financí.

### 4.1 Společné finance

Evidence všech společných příjmů a výdajů domácnosti.

Každá transakce obsahuje:

- Jedinečné ID.
- Název transakce.
- Popis.
- Částku.
- Datum a čas.
- Kategorii.
- Osobu, která záznam vytvořila.
- Osobu, která platbu provedla.
- Způsob platby.
- Způsob rozdělení nákladů.
- Přílohu nebo fotografii účtenky.
- Stav úhrady.
- Poznámku.

Kategorie:

- Bydlení.
- Energie.
- Voda.
- Internet.
- Potraviny.
- Drogerie.
- Opravy.
- Údržba.
- Vybavení domácnosti.
- Doprava.
- Ostatní.

### 4.2 Rozdělování nákladů

Podporovat následující způsoby:

- Rovným dílem mezi tři osoby.
- Procentuálním rozdělením.
- Pevnými částkami.
- Individuálním rozdělením podle konkrétního výdaje.
- Úhradou jedním členem.
- Úhradou dvěma členy.
- Vlastním rozdělením podílů.

Systém automaticky vypočítá:

- Kolik má každý zaplatit.
- Kolik skutečně zaplatil.
- Kdo má přeplatek.
- Kdo má nedoplatek.
- Kolik je potřeba vzájemně vyrovnat.

Zohledňovat musí již uskutečněné úhrady, aby nevznikaly duplicitní dluhy.

### 4.3 Osobní finance

Každý člen má samostatnou finanční evidenci.

Možnosti:

- Hotovost.
- Bankovní účty.
- Příjmy.
- Výdaje.
- Spoření.
- Investice.
- Pohledávky.
- Dluhy.
- Osobní finanční cíle.

U každého účtu musí být možné evidovat počáteční zůstatek, pohyby a aktuální zůstatek.

Osobní finance se nesmějí automaticky zobrazovat ostatním členům.

### 4.4 Finanční přehledy

- Denní přehled.
- Týdenní přehled.
- Měsíční přehled.
- Roční přehled.
- Přehled podle kategorií.
- Přehled podle osob.
- Vývoj příjmů a výdajů.
- Historie zůstatků.

## 5. Chatovací systém

Plnohodnotný interní komunikační systém.

### 5.1 Společný chat

Jedna hlavní skupinová konverzace pro všechny tři bratry.

Funkce:

- Textové zprávy.
- Fotografie.
- Videa.
- Hlasové zprávy.
- Dokumenty.
- Reakce na zprávy.
- Odpovědi na konkrétní zprávy.
- Citace zpráv.
- Připnuté zprávy.
- Vyhledávání.
- Informace o přečtení.
- Indikátor psaní.
- Oznámení o nových zprávách.

### 5.2 Soukromé chaty

Automaticky vytvořit tři soukromé konverzace mezi jednotlivými dvojicemi bratrů.

Každá konverzace musí být přístupná výhradně jejím účastníkům.

### 5.3 Další skupinové chaty

Možnost vytvářet vlastní skupiny.

Příklady:

- Opravy domu.
- Nákupy.
- Finance.
- Plány.
- Ostatní.

Každá skupina bude mít vlastní název, členy, fotografii a nastavení.

### 5.4 Propojení chatů

Možnost posílat přímo do konverzace:

- Finanční transakce.
- Úkoly.
- Nákupní položky.
- Události.
- Dokumenty.
- Půjčky.
- Odkazy na konkrétní záznamy.

## 6. Evidence majetku

Evidence společných i osobních věcí.

Každá položka obsahuje:

- Název.
- Kategorie.
- Fotografie.
- Popis.
- Datum pořízení.
- Pořizovací cenu.
- Aktuální odhadovanou hodnotu.
- Vlastníka.
- Spoluvlastnické podíly.
- Umístění.
- Doklady.
- Záruku.
- Stav.
- Poznámky.

Kategorie:

- Automobily.
- Motocykly.
- Elektronika.
- Nářadí.
- Nábytek.
- Spotřebiče.
- Sportovní vybavení.
- Ostatní.

Možnost nastavit:

- Osobní vlastnictví.
- Společné vlastnictví.
- Spoluvlastnictví.

## 7. Evidence půjček a věcí

Samostatný modul pro finanční půjčky a zapůjčené předměty.

### 7.1 Půjčky peněz

Zaznamenávat:

- Kdo půjčil.
- Komu půjčil.
- Částku.
- Datum půjčení.
- Datum splatnosti.
- Účel.
- Historii splátek.
- Zbývající částku.
- Stav půjčky.

Podporovat částečné splátky a úplné vypořádání.

### 7.2 Zapůjčené věci

Evidence:

- Název předmětu.
- Fotografie.
- Majitel.
- Osoba, která si předmět půjčila.
- Datum zapůjčení.
- Plánované vrácení.
- Skutečné vrácení.
- Stav při předání.
- Stav při vrácení.
- Poznámky.

### 7.3 Upozornění

- Blížící se splatnost.
- Nezaplacená půjčka.
- Zpožděná splátka.
- Nevrácený předmět.
- Překročení termínu vrácení.

## 8. Společný nákupní seznam

Interaktivní seznam dostupný všem třem členům.

Funkce:

- Přidávání položek.
- Úprava položek.
- Mazání položek.
- Kategorie.
- Počet kusů.
- Předpokládaná cena.
- Skutečná cena.
- Priorita.
- Poznámky.
- Označení zakoupené položky.
- Záznam osoby, která nákup provedla.
- Datum nákupu.

Kategorie:

- Potraviny.
- Drogerie.
- Domácnost.
- Stavebniny.
- Elektronika.
- Ostatní.

Možnost vytvořit více seznamů.

Po zakoupení položky lze vytvořit společnou finanční transakci. Před vytvořením transakce musí být možné zkontrolovat částku a zabránit dvojímu zaúčtování.

Všechny změny se okamžitě synchronizují mezi uživateli.

## 9. Domácí rozpočet

Možnost nastavit společný měsíční rozpočet.

Funkce:

- Celkový rozpočet.
- Rozpočty podle kategorií.
- Plánované příjmy.
- Maximální výdaje.
- Finanční rezerva.
- Měsíční limity.
- Upozornění při překročení limitu.

Systém zobrazuje:

- Celkový rozpočet.
- Skutečné výdaje.
- Zbývající částku.
- Procentuální čerpání.
- Překročené limity.
- Vývoj oproti minulým měsícům.

## 10. Společné finanční cíle

Možnost vytvářet společné i osobní cíle.

Příklady:

- Rekonstrukce domu.
- Nová střecha.
- Vybavení domácnosti.
- Nové auto.
- Finanční rezerva.

Každý cíl obsahuje:

- Název.
- Popis.
- Cílovou částku.
- Aktuálně naspořeno.
- Termín dokončení.
- Příspěvky jednotlivých osob.
- Historii příspěvků.
- Procento splnění.
- Fotografie.

## 11. Kalendář

Společný a osobní kalendář.

Typy událostí:

- Společné události.
- Osobní události.
- Termíny plateb.
- Splatnosti půjček.
- Plánované opravy.
- Nákupy.
- Rodinné události.
- Připomínky.

Možnost:

- Vytvářet události.
- Přidělovat účastníky.
- Nastavovat opakování.
- Přidávat poznámky.
- Připojovat dokumenty.
- Nastavovat upozornění.

## 12. Úkoly a povinnosti

Evidence úkolů jednotlivých členů i společných úkolů.

Každý úkol obsahuje:

- Název.
- Popis.
- Odpovědnou osobu.
- Termín dokončení.
- Prioritu.
- Stav.
- Přílohy.
- Poznámky.
- Historii změn.

Stavy:

- Nový.
- Probíhá.
- Čeká se.
- Dokončeno.
- Zrušeno.

Možnost přiřadit úkol více osobám a sledovat průběh jeho plnění.

## 13. Dokumenty a soubory

Centrální úložiště společných a osobních dokumentů.

Podporované formáty:

- PDF.
- JPG.
- PNG.
- DOCX.
- XLSX.
- Další běžné formáty.

Funkce:

- Nahrávání.
- Stahování.
- Náhled.
- Vyhledávání.
- Kategorie.
- Přiřazení k záznamům.
- Historie nahrání.
- Nastavení viditelnosti.

Každý soubor musí respektovat oprávnění svého vlastníka nebo společného prostoru.

## 14. Statistiky

Samostatný analytický modul.

Společné statistiky:

- Měsíční výdaje.
- Roční výdaje.
- Příjmy.
- Výdaje podle kategorií.
- Výdaje podle členů.
- Vývoj společných financí.
- Plnění rozpočtu.
- Vývoj společných úspor.
- Plnění cílů.
- Půjčky a závazky.
- Historie nákupů.

Osobní statistiky:

- Osobní příjmy.
- Osobní výdaje.
- Vývoj zůstatků.
- Osobní úspory.
- Osobní cíle.
- Osobní majetek.

Možnost filtrování podle období a exportu dat.

## 15. Automatické měsíční reporty

Každý první den v měsíci automaticky vytvořit report za předchozí kalendářní měsíc.

### 15.1 Společný report

Obsah:

- Počáteční a konečný stav společné finanční evidence.
- Celkové příjmy.
- Celkové výdaje.
- Výdaje podle kategorií.
- Kdo kolik zaplatil.
- Rozdělení nákladů.
- Přeplatky a nedoplatky.
- Plnění rozpočtu.
- Vývoj finančních cílů.
- Nové půjčky.
- Splacené půjčky.
- Nevrácené věci.
- Nakoupené položky.
- Splněné úkoly.
- Nesplněné úkoly.

### 15.2 Osobní report

Každý člen obdrží svůj soukromý report.

Obsah:

- Osobní příjmy.
- Osobní výdaje.
- Vývoj zůstatků.
- Osobní cíle.
- Osobní půjčky.
- Osobní úkoly.
- Osobní statistiky.

Osobní report nesmí být automaticky dostupný ostatním členům.

### 15.3 Ukládání reportů

- Historie všech měsíčních reportů.
- Export do PDF.
- Zobrazení přímo v aplikaci.
- Možnost stáhnout starší reporty.
- Oznámení o vytvoření reportu.

## 16. Historie a audit

Jedna z nejdůležitějších funkcí celé aplikace.

Každá změna společného záznamu musí být dohledatelná.

Zaznamenávat:

- Vytvoření záznamu.
- Úpravu záznamu.
- Smazání záznamu.
- Změnu finanční částky.
- Změnu vlastníka.
- Změnu viditelnosti.
- Změnu oprávnění.
- Úhradu.
- Splátku.
- Dokončení úkolu.
- Změnu rozpočtu.
- Změnu společného cíle.
- Přidání dokumentu.

Každý auditní záznam musí obsahovat:

- ID události.
- Uživatele.
- Datum a čas.
- Typ operace.
- ID dotčeného záznamu.
- Původní hodnotu.
- Novou hodnotu.

Auditní záznamy musí být chráněny před běžným mazáním a úpravami.

Opravy se zaznamenávají jako nové události, nikoliv jako neviditelné přepsání historie.

Soukromé změny zůstávají v soukromé historii příslušného uživatele.

## 17. Notifikace a upozornění

Systém upozornění pro:

- Nové zprávy.
- Nové úkoly.
- Blížící se termíny.
- Nezaplacené půjčky.
- Nevrácené věci.
- Překročení rozpočtu.
- Nové finanční transakce.
- Nové dokumenty.
- Změny společných údajů.
- Vytvoření měsíčního reportu.

Každý uživatel si může individuálně nastavit, jaká upozornění chce dostávat.

## 18. Vyhledávání

Globální vyhledávání napříč dostupnými daty.

Vyhledávat:

- Transakce.
- Zprávy.
- Dokumenty.
- Majetek.
- Půjčky.
- Úkoly.
- Události.
- Nákupy.

Výsledky musí respektovat oprávnění přihlášeného uživatele.

## 19. Nastavení

Osobní nastavení:

- Profil.
- Heslo.
- Profilová fotografie.
- Oznámení.
- Viditelnost údajů.
- Jazyk.
- Časové pásmo.
- Nastavení účtů.

Společná nastavení:

- Kategorie výdajů.
- Výchozí rozdělování nákladů.
- Společný rozpočet.
- Měsíční reporty.
- Nastavení upozornění.
- Správa členů a oprávnění.

## 20. Technická architektura

Preferovaný technologický stack:

**Frontend:**

- React.
- TypeScript.
- Responzivní aplikace.
- PWA.

**Backend:**

- Node.js.
- REST API.
- Socket.IO pro živou komunikaci.
- Samostatná obchodní logika jednotlivých modulů.

**Databáze:**

- MongoDB Atlas.

**Hosting:**

- Render.

**Úložiště:**

- Privátní cloudové úložiště pro dokumenty a fotografie.

### 20.1 Databázové kolekce

Minimálně vytvořit:

- `users`
- `profiles`
- `permissions`
- `shared_finances`
- `personal_finances`
- `accounts`
- `transactions`
- `expense_categories`
- `budgets`
- `savings_goals`
- `goal_contributions`
- `chats`
- `chat_members`
- `messages`
- `message_attachments`
- `assets`
- `loans`
- `loan_payments`
- `borrowed_items`
- `shopping_lists`
- `shopping_items`
- `calendar_events`
- `tasks`
- `documents`
- `audit_logs`
- `monthly_reports`
- `notifications`

Všechny důležité záznamy musí obsahovat jednoznačné ID, datum vytvoření, autora a potřebná metadata.

## 21. Zabezpečení

Povinné:

- Bezpečné přihlašování.
- Hashování hesel.
- Bezpečné relace.
- Kontrola oprávnění na serveru.
- Ochrana osobních údajů.
- Ochrana soukromých dokumentů.
- HTTPS.
- Validace vstupů.
- Ochrana proti neoprávněnému přístupu.
- Audit důležitých operací.
- Automatické zálohování.
- Ověřená obnova dat.

Soukromá data nesmějí být dostupná jiným členům ani přímým API požadavkem.

## 22. Zálohování a obnova

Automaticky zálohovat:

- Databázi.
- Důležité dokumenty.
- Přílohy.
- Konfigurační údaje.

Vytvořit postup obnovy ze zálohy.

Pravidelně ověřovat, že zálohy lze skutečně obnovit.

## 23. Mobilní a počítačová verze

Aplikace musí být plně funkční na:

- iPhone.
- Android.
- Windows.
- macOS.
- Běžných webových prohlížečích.

Požaduji instalovatelnou PWA s možností přidání na domovskou obrazovku.

Mobilní aplikace musí podporovat:

- Fotoaparát.
- Nahrávání fotografií.
- Nahrávání dokumentů.
- Push notifikace v podporovaných prohlížečích.
- Živou synchronizaci.
- Přizpůsobené dotykové ovládání.

## 24. Výkon a stabilita

- Optimalizované databázové dotazy.
- Indexy pro často používané údaje.
- Stránkování dlouhých seznamů.
- Načítání dat podle potřeby.
- Efektivní synchronizace.
- Ošetření výpadků připojení.
- Ochrana před duplicitními požadavky.
- Správné zpracování chyb.
- Logování serverových chyb.

Běžné operace musí reagovat rychle i při současném používání všemi třemi členy.

## 25. Testování

Před dokončením otestovat:

1. Vytvoření a přihlášení všech tří účtů.
2. Oddělení osobních a společných dat.
3. Oprávnění k soukromým profilům.
4. Společné finanční transakce.
5. Rozdělování nákladů.
6. Osobní finance.
7. Skupinový chat.
8. Všechny tři soukromé chaty.
9. Odesílání příloh.
10. Evidence majetku.
11. Půjčky a splátky.
12. Nákupní seznam.
13. Domácí rozpočet.
14. Společné cíle.
15. Kalendář.
16. Úkoly.
17. Dokumenty.
18. Statistiky.
19. Automatické měsíční reporty.
20. Auditní historii.
21. Notifikace.
22. Zálohování a obnovu.
23. Mobilní a desktopovou verzi.

## 26. Pravidla vývoje

- Nejde o prototyp, ale o produkční aplikaci.
- Každá funkce musí být skutečně funkční.
- Nepoužívat statická ukázková data jako náhradu databáze.
- Nevytvářet nefunkční tlačítka.
- Nevynechávat moduly.
- Zachovat oddělení osobních a společných údajů.
- Všechny důležité operace auditovat.
- Průběžně testovat.
- Udržovat dokumentaci.
- Připravit aplikaci na budoucí rozšíření.
- Neprovádět destruktivní změny dat bez ochrany a kontroly.

## 27. Konečný cíl

Vytvořit kompletní soukromý systém NÁŠ DOMOV, který budou tři bratři používat jako centrální místo pro řízení domácnosti, financí, majetku, komunikace a společných povinností.

Každý člen musí mít své soukromí, vlastní evidenci a možnost sdílet pouze to, co sám povolí.

Společná data musí být vždy aktuální, přehledná a dohledatelná.

Výsledkem musí být nasazená, zabezpečená, stabilní a plně funkční aplikace, nikoliv pouze grafický návrh nebo sada nedokončených obrazovek.
