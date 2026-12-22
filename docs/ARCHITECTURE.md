# Architektura

```
client/   React + TS PWA (Vite). Design systém v src/components, rozložení v src/layout.
server/   Express 5 REST API + Socket.IO, mongoose.
  src/modules/<modul>/   routy a obchodní logika jednotlivých modulů
  src/services/          sdílené služby (viditelnost, audit, relace, uživatelé)
  src/models/            mongoose modely (kolekce dle specifikace 20.1)
  src/realtime/          sběrnice událostí a Socket.IO
```

V produkci běží jedna služba: server servíruje `/api`, `/socket.io` i sestavenou PWA
(stejná doména = jednodušší a bezpečnější cookies).

## Bezpečnost

- **Hesla:** bcrypt (12 kol), min. 10 znaků. Stejná chyba a podobná doba odezvy pro neexistující účet.
- **Relace:** náhodný 256bit token v `httpOnly`, `SameSite=Lax`, v produkci `Secure` cookie.
  V DB je jen SHA-256 otisk; relace mají TTL a po změně hesla se ostatní relace zruší.
- **CSRF:** požadavky měnící data musí nést hlavičku `X-Requested-With: muj-domov`.
- **Rate limit** přihlášení (10 pokusů / 15 min / IP), `helmet` s CSP, vynucené HTTPS za proxy.
- **Validace vstupů:** zod u každého endpointu, neznámá pole se odmítají.
- **Viditelnost:** každý záznam s osobním obsahem má `ownerId`, `visibility` a `allowedUserIds`.
  Seznamy se filtrují v DB dotazu (`visibleTo`), detail cizího soukromého záznamu vrací 404.
- **Audit:** `audit_logs` jsou na úrovni modelu jen pro přidávání (update/delete hooky vyhodí chybu).
  Soukromé změny mají `scope: private` a vidí je jen jejich autor.
- **Socket.IO:** připojení jen s platnou relací; události se posílají do místnosti domácnosti,
  nebo jen konkrétním uživatelům.

## Přidání nového modulu

1. Model s `schema.plugin(visibilityPlugin)` (pokud má vlastníka/viditelnost).
2. Routy v `src/modules/<modul>/routes.ts`, čtení přes `visibleTo`, zápis přes `canEdit`/`canManage`.
3. Každá změna `audit({...})` se `scope` podle viditelnosti záznamu.
4. Živé změny přes `publish()` se správným publikem.
5. Obrazovky skládat z komponent `client/src/components`, položku přidat do `layout/navigation.ts`.
6. Testy oprávnění: vlastník / vybraný člen / ostatní / přímý dotaz na ID.
