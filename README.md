# Náš domov

Soukromá aplikace pro správu domácnosti: společné a osobní finance, kalendář, nákupy, majetek,
opravy, dokumenty a Finanční guru. Osobní data každého člena jsou oddělená od společných.

- **Klient:** React + TypeScript, instalovatelná PWA (`client/`)
- **Databáze, přihlášení, soubory a živá synchronizace:** Supabase (`supabase/`)
- **Hosting:** Render, statický web (`render.yaml`)

Co je hotové a co zbývá: [docs/ROADMAP.md](docs/ROADMAP.md).
Architektura a bezpečnost: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Nasazení: [docs/NASAZENI.md](docs/NASAZENI.md). Zálohy a obnova: [docs/ZALOHY.md](docs/ZALOHY.md).

## Lokální vývoj

Požadavky: Node.js 22+ a Docker.

```bash
npm install
npx supabase start                        # lokální Supabase včetně migrací
cp client/.env.example client/.env.local  # doplňte PUBLISHABLE_KEY z předchozího příkazu
npm run dev                               # http://localhost:5173
```

E-maily (ověření účtu, obnova hesla) se lokálně neodesílají, najdete je na http://127.0.0.1:54324.

## Testy

```bash
docker run -d --name pg -e POSTGRES_PASSWORD=postgres -p 54329:5432 postgres:17
npm test            # komponenty a výpočty klienta + pravidla přístupu v databázi
npm run typecheck
```

Databázové testy si zakládají vlastní databázi a spouštějí v ní všechny migrace.
Jinou adresu jim nastavíte proměnnou `TEST_DATABASE_URL`.
