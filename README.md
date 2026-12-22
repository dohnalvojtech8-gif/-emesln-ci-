# Náš domov

Soukromý domácí informační a organizační systém pro tři bratry: společné a osobní finance, chat,
majetek, půjčky, nákupy, úkoly, kalendář, dokumenty, statistiky a auditní historie na jednom místě.

- **Frontend:** React + TypeScript, instalovatelná PWA (`client/`)
- **Backend:** Node.js, Express REST API, Socket.IO pro živou synchronizaci (`server/`)
- **Databáze:** MongoDB (MongoDB Atlas v produkci)
- **Hosting:** Render (`render.yaml`)

Závazný design: `docs/DESIGN_SPEC.md`. Plán stavby po etapách: [docs/ROADMAP.md](docs/ROADMAP.md).
Architektura a bezpečnost: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Lokální vývoj

Požadavky: Node.js 22+, MongoDB 7+ (např. `docker run -d -p 27017:27017 mongo:7`).

```bash
npm install
cp .env.example .env          # upravte MONGODB_URI
npm run dev --workspace server  # API na http://localhost:4000
npm run dev --workspace client  # aplikace na http://localhost:5173
```

### Založení účtů

Účty se zakládají příkazem (registrace z webu záměrně neexistuje, maximum jsou 3 členové):

```bash
npm run create-user -- --email petr@example.cz --first Petr --last Novák --nick Péťa
```

Heslo (min. 10 znaků) se zadá interaktivně, nebo přes proměnnou `NEW_USER_PASSWORD`.

## Testy

```bash
npm test            # server (proti skutečné MongoDB, TEST_MONGODB_URI) + klient
npm run typecheck
```

Serverové testy si vytvoří vlastní dočasnou databázi a po sobě ji smažou.

## Produkční build

```bash
npm run build && npm start   # server servíruje API i sestavenou PWA na jednom portu
```
