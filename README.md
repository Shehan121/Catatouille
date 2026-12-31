# Catatouille

[![CI](https://github.com/Shehan121/Catatouille/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Shehan121/Catatouille/actions/workflows/ci.yml)

**Scan it. Track it. Cook it.**

Catatouille is a kitchen assistant designed to help people waste less food. It tracks grocery expiry dates, helps you use ingredients in time, and suggests recipes based on your pantry and kitchen equipment.

## Project status

The local MVP has a persistent pantry, kitchen-equipment preferences, expiry reminders with a configurable lead time and optional browser notifications, rule-based recipe suggestions, and a shopping list built from them. Names and use-by dates can be read from a photo of a label. People sign in with an email address and password, and every household has its own data. AI-generated recipes and push notifications are not connected.

## Tech stack

- React and TypeScript
- Vite for local development and production builds
- Node.js HTTP server with SQLite for pantry storage
- Lucide for interface icons
- CSS for responsive styling

## Automation

GitHub Actions runs lint, frontend and API builds, API tests, and Playwright browser tests on pull requests and pushes to `main`. Dependabot checks npm dependencies and GitHub Actions weekly.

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

The Vite server proxies `/api` requests to `http://127.0.0.1:3001`. SQLite data is stored in `data/catatouille.sqlite` by default; set `DATABASE_PATH` to use another location. Schema changes are managed via versioned SQLite migrations (`PRAGMA user_version`); see [docs/migrations.md](docs/migrations.md) for how to add a migration. Expiry and use-by comparisons use the server's local calendar date by default; set `CATATOUILLE_TIMEZONE` to an IANA timezone name (such as `America/New_York` or `UTC`) to override it. The API binds to `127.0.0.1` by default. Open the app and create the first account, which takes over anything already in the database. See [docs/accounts.md](docs/accounts.md) for sign-in, settings and forgotten passwords.

Run the production builds, API tests, and lint with:

```bash
npm run build
npm run build:api
npm run test:api
npm run test:web
npm run lint
```

To run the browser tests locally, install Chromium once and run Playwright:

```bash
npx playwright install chromium
npm run test:e2e
```

The browser tests start their own frontend and API and use an in-memory SQLite database, so they do not touch `data/catatouille.sqlite`.

Browser notifications are switched on per device in the "Use soon" panel. They need a secure context (`https` or `localhost`) and only arrive while Catatouille is open in a tab, including a background tab. The app checks every 15 minutes, and each item and date is announced once per device. There is no push server, so nothing arrives when the app is closed; the in-app list always shows the same reminders.

Everything except `GET /api/health` and signing in needs a session, see [docs/accounts.md](docs/accounts.md). The API supports pantry item `GET`, `POST`, `PATCH`, and `DELETE` under `/api/pantry`, `GET` and `PUT /api/equipment`, `GET` and `PUT /api/reminder-settings`, `GET /api/shopping-list`, `POST /api/shopping-list/recipes`, and `PATCH` and `DELETE` under `/api/shopping-list`, plus `GET /api/notifications`, `GET /api/recipes` and `GET /api/recipes/{id}`. `POST /api/pantry/{id}/outcome` records an item as `consumed` or `discarded` and takes it out of the pantry, and `GET /api/history` lists those records. `POST /api/pantry/bulk` removes or updates several items at once and lists the ones it could not change. `GET /api/export` and `POST /api/import` move pantry items and equipment settings between servers; see [docs/pantry-export.md](docs/pantry-export.md).

## Guided setup

A new kitchen, with no pantry items and no food history, offers a two-step setup above the dashboard. Nothing is saved until the last step, and then equipment and starter items are saved together. Whether it was finished or dismissed is remembered per browser under the `catatouille.setup` key in local storage. An empty pantry can start it again. The starter items are in `src/features/setup/starterItems.ts`.

## Scanning labels

"Add an item" can fill in the name and use-by date from a photo or picture of a label. It shows how sure it is, and nothing is saved until you press "Add to pantry". Typing always works, also without a camera.

The text is read in the browser with [Tesseract.js](https://github.com/naptha/tesseract.js), so pictures never leave the device and there is no service to pay for. The reader is about 7 MB, is served by this app and is only loaded for the first scan. It uses the English model, and `src/features/scan/parseLabel.ts` finds dates written in English or German. Dot-printed, curved or shiny dates are often misread, so check the date. Numeric dates such as 04/03/2027 are read day first, except in browsers set to US English, and the other reading is offered too.

## Recipe details and cooking mode

"View recipe" on an idea, or the name of a saved recipe, opens its ingredients, equipment, timing and steps. The number of servings, from 1 to 24, changes every amount, including what "Add missing to shopping list" adds. "Start cooking" shows the steps one below the other to check off. Servings and checkmarks are kept in the browser session, so a reload does not lose them. An open recipe has its own address, so the back button closes it.

## Phones and tablets

The layout is checked by `e2e/mobile.spec.ts` at 320x568, 390x844, 844x390 and 768x1024 with touch: no sideways scrolling, and controls of at least 44 by 44 pixels. The touch and narrow layouts are in `src/touch.css`. The pantry list follows the width of its own panel, not of the window.

## Installing and offline use

Over `https` or on `localhost`, a production build can be installed like an app. Without a connection it opens, shows the last known pantry with its time, and refuses changes instead of pretending to save them. See [docs/offline.md](docs/offline.md) for supported browsers and limits. `npm run dev` has no offline files; use `npm run build` and `npm run preview` to try them.

## Printing and sharing recipes

Each recipe idea has Print and Share buttons. Share opens the device's share sheet. Where there is none it copies the text, and where copying is blocked, such as on plain `http`, it shows the text to copy by hand. The text lists the recipe's ingredients as "Already have", "Still need" and "Optional". It uses the recipe's own ingredient names, never your pantry entries, their amounts or dates, and it has no link to your server.

## Adding a recipe

Recipes live in `server/src/catalog.ts` and use foods from `server/src/ingredients.ts`, which holds the names that match pantry items, typical calories per 100 g, and the weight of units such as a slice. Calories per serving are calculated from the quantities, so they are never typed in by hand. The minutes of the `steps` must add up to `minutes`, and a step should not name an amount, because amounts change with the servings. `optionalIngredients` lists extras that are shown but not matched, counted or added to shopping lists. They are approximate: food values are typical figures, and brands and varieties differ.

## Project structure

```text
.github/
  workflows/ci.yml  Pull request and main-branch CI
e2e/                Browser end-to-end tests
src/
  features/
    account/      Sign-in page
    dashboard/    Dashboard screen and styles
    data/         Pantry export and import
    history/      Food history list
    offline/      Message shown without a connection
    pantry/       Pantry item form, removal and bulk changes
    recipes/      Recipe details, cooking mode, print sheet and sharing
    scan/         Label reading on the device
    setup/        Guided setup for a new kitchen
    shopping/     Shopping list
    reminders/    Reminder lead time and notification settings
  lib/api.ts      Frontend API client
  lib/reminderNotifications.ts  Browser notification delivery
  AccountGate.tsx Decides between the sign-in page and the app
  App.tsx         App shell and navigation
  types.ts        Shared domain types
server/
  src/             HTTP API, SQLite store, validation, and suggestion logic
  test/            API tests and isolated browser-test API server
playwright.config.ts
```

## Contributing

The `main` branch is protected: changes must be submitted through a pull request, and the rule applies to repository administrators. Pull requests automatically request `@Shehan121` and `@Bihandu-De-Silva` as code owners. Reviews are not required yet, so a solo contributor can still merge their own pull request.

## Product direction

- Keep a pantry with expiry reminders
- Suggest recipes that use soon-to-expire ingredients
- Match suggestions to the equipment available at home
- Show estimated calories per recipe and serving

See the roadmap and background in the project issues as implementation decisions are made.

## Contributors

- [Shehan](https://github.com/Shehan121)
- [Bihandu De Silva](https://github.com/Bihandu-De-Silva)

## License

Released under the [MIT License](LICENSE).
