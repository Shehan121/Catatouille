# Catatouille

**Scan it. Track it. Cook it.**

Catatouille is a kitchen assistant designed to help people waste less food. It tracks grocery expiry dates, helps you use ingredients in time, and suggests recipes based on your pantry and kitchen equipment.

## Project status

The local MVP has a persistent pantry, kitchen-equipment preferences, in-app expiry reminders, and rule-based recipe suggestions. OCR, AI-generated recipes, user accounts, and push notifications are not connected.

## Tech stack

- React and TypeScript
- Vite for local development and production builds
- Node.js HTTP server with SQLite for pantry storage
- Lucide for interface icons
- CSS for responsive styling

## Getting started

Requires Node.js 22.13+.

```bash
npm install
npm run dev
```

In a second terminal, start the pantry API:

```bash
npm run dev:api
```

The Vite server proxies `/api` requests to `http://127.0.0.1:3001`. SQLite data is stored in `data/catatouille.sqlite` by default; set `DATABASE_PATH` to use another location. The API binds to `127.0.0.1` by default and has no authentication, so keep it private.

Check the production build and lint the code with:

```bash
npm run build
npm run build:api
npm run test:api
npm run lint
```

The API supports `GET /api/health`, pantry item `GET`, `POST`, `PATCH`, and `DELETE` under `/api/pantry`, `GET` and `PUT /api/equipment`, plus `GET /api/notifications` and `GET /api/recipes`.

## Project structure

```text
src/
  features/
    dashboard/    Dashboard screen and styles
    pantry/       Pantry item form
  lib/api.ts      Frontend API client
  App.tsx         App shell and navigation
  types.ts        Shared domain types
server/
  src/            HTTP API, SQLite store, validation, and suggestion logic
  test/           API and service tests
```

## Contributing

The `main` branch is protected: changes must be submitted through a pull request, and the rule applies to repository administrators. Pull requests automatically request `@Shehan121` and `@Bihandu-De-Silva` as code owners. Reviews are not required yet, so a solo contributor can still merge their own pull request.

## Product direction

- Read product names and expiry dates from grocery photos
- Keep a pantry with expiry reminders
- Suggest recipes that use soon-to-expire ingredients
- Match suggestions to the equipment available at home
- Show estimated calories per recipe and serving

See the roadmap and background in the project issues as implementation decisions are made.
