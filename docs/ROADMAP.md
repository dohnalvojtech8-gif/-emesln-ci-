# Plán stavby po etapách

Každá etapa = jeden pull request. Procenta udávají podíl na celé aplikaci.

| # | Etapa | Podíl | Stav |
|---|-------|------:|------|
| 1 | Základ: přihlášení, 3 účty, viditelnost dat, audit, design systém, PWA | 10 % | hotovo (PR) |
| 2 | Společné finance, rozdělování nákladů, vyrovnání | 15 % | čeká |
| 3 | Osobní finance (účty, zůstatky, pohyby) | 8 % | čeká |
| 4 | Chat: společný, 3 soukromé, skupiny, přílohy, reakce, živě | 12 % | čeká |
| 5 | Dokumenty a privátní úložiště souborů, profilové fotografie | 7 % | čeká |
| 6 | Nákupní seznamy (+ převod na transakci bez dvojího zaúčtování) | 5 % | čeká |
| 7 | Úkoly a kalendář | 8 % | čeká |
| 8 | Majetek, půjčky a zapůjčené věci | 8 % | čeká |
| 9 | Rozpočet a finanční cíle | 7 % | čeká |
| 10 | Statistiky a automatické měsíční reporty (PDF) | 8 % | čeká |
| 11 | Notifikace (push), globální vyhledávání, nastavení dashboardu | 6 % | čeká |
| 12 | Zálohy a ověřená obnova, nasazení Render + MongoDB Atlas, finální testy | 6 % | čeká |

## Co obsahuje etapa 1

- Tři uživatelské účty (zakládání příkazem `create-user`, limit 3 členů), bezpečné přihlášení.
- Profily (jméno, příjmení, přezdívka, popis, barva, jazyk, časové pásmo) a jejich sdílení po sekcích.
- Obecný model viditelnosti SPOLEČNÉ / SOUKROMÉ / VYBRANÉ kontrolovaný na serveru (`visibilityPlugin`, `visibleTo`, `canView`, `canEdit`, `canManage`) – každý další modul ho použije.
- Neměnný auditní log (`audit_logs`) s původní a novou hodnotou, společná a soukromá historie.
- Socket.IO: ověřené připojení, přítomnost členů, okamžitá synchronizace.
- Design systém podle DESIGN_SPEC a rozložení desktop / tablet / mobil, instalovatelná PWA.

Komponenty vázané na konkrétní moduly (FinanceCard, ChartCard, TransactionRow, TaskCard,
ShoppingListCard, SavingsGoalCard, ChatSidebar, ChatConversation) vzniknou v etapách
svých modulů, aby v aplikaci nebyly prvky bez funkce.
