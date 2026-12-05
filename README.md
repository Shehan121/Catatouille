# Catatoile

**Scan it. Track it. Cook it.**

Catatoile is a kitchen assistant designed to help people waste less food. It tracks grocery expiry dates, helps you use ingredients in time, and suggests recipes based on your pantry and kitchen equipment.

## Project status

The project is at the web-app foundation stage. The current dashboard is a responsive UI prototype backed by sample data; scanning, accounts, storage, notifications, and recipe generation are not connected yet.

## Tech stack

- React and TypeScript
- Vite for local development and production builds
- Lucide for interface icons
- CSS for responsive styling

## Getting started

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Check the production build and lint the code with:

```bash
npm run build
npm run lint
```

## Project structure

```text
src/
  features/
    dashboard/    Dashboard screen and styles
    pantry/       Pantry types and sample kitchen data
  App.tsx         App shell and navigation
  types.ts        Shared domain types
```

## Contributing

The `main` branch is protected: changes must be submitted through a pull request, and the rule applies to repository administrators. Pull requests automatically request `@Shehan121` as the code owner. Reviews are not required yet, so a solo contributor can still merge their own pull request.

## Product direction

- Read product names and expiry dates from grocery photos
- Keep a pantry with expiry reminders
- Suggest recipes that use soon-to-expire ingredients
- Match suggestions to the equipment available at home
- Show estimated calories per recipe and serving

See the roadmap and background in the project issues as implementation decisions are made.
