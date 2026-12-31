# Changelog

All notable changes to this project are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
The project is pre-1.0, so the minor version may include breaking changes to the
local API and database file.

## [Unreleased]

### Added

- Pantry export and validated, all-or-nothing import, with duplicates reported
  before anything is written (#10).
- Food history: removing an item asks whether it was used or thrown away, and
  keeps a record of it (#23).

### Changed

- Connection, validation and server errors are worded differently, every failure
  can be retried in place, and a pantry that failed to load is no longer shown as
  empty (#33).

### In review

- Installable app that opens without a connection and shows the last known pantry and
  opened recipes. Changes are refused offline, never reported as saved (#28).
- Accounts with email and password, and a separate pantry for every household. All
  data needs a signed-in session. The first account takes over existing data, and the
  database can no longer be opened by older versions (#13).
- Label scanning: a photo or picture of a label fills in the item name and use-by
  date for review. The text is read on the device, not by a service (#7).
- Pantry layout for phones and tablets: stacked rows, larger touch targets, clearer
  focus outlines, and no sideways scrolling (#34).
- Recipe details with ingredients, equipment, timing and steps, for ideas and saved
  recipes, adjustable servings, and a cooking mode with steps to check off (#29).
- Guided setup for a new kitchen: choose equipment and starter items in two steps
  that never block the page, plus next steps in the empty pantry and recipe
  sections (#30).
- Print and share for recipe ideas, with what you have, what you need and optional
  extras. Shared text holds the recipe only: no link, and no pantry item names,
  amounts or dates (#32).
- Bulk pantry updates: select several items to remove them, or to change their
  category or use-by date, in one confirmed step that names any item it could not
  change (#31).
- Shopping list built from recipe ideas: adds what the pantry is missing, combines
  the same ingredient across recipes, and keeps purchased items in SQLite (#22).
- Fifteen recipes with quantities and servings, calories calculated from those
  quantities, and ranking that weighs pantry coverage against use-by dates. Food
  past its date no longer moves a recipe up (#6).
- Configurable expiry reminders: choose the lead time, and turn on browser
  notifications that announce each item and date once per device (#8).
- Saved recipes with SQLite persistence: save and unsave ideas, a saved-recipes
  view, and stale entries handled when a recipe leaves the catalog (#21).
- Keyboard and screen-reader support: focus-trapped dialog with Escape and focus
  return, announced save and error states, skip link, accessible table counts (#12).
- Private-by-default home-server deployment: Docker Compose with nginx in front,
  systemd unit, backup script, deployment guide, and a health check that probes
  SQLite (#9).

## [0.1.0] - 2026-12-07

First state of the local MVP, covering the work merged to `main` before the
repository was documented as a product.

### Added

- React and TypeScript dashboard with a persistent pantry list, ordering items by
  use-by date and flagging those that need attention.
- Pantry API on Node's HTTP server with Zod validation and SQLite storage:
  create, read, update and delete items under `/api/pantry`.
- Kitchen equipment preferences that gate which recipe ideas are shown.
- Rule-based recipe suggestions that match pantry ingredients and available
  equipment, with estimated time and calories per serving.
- Expiry reminders for items due within three days, including overdue items.
- Pantry search, category and expiry filters, sorting, and a no-results state.
- Browser end-to-end tests with Playwright, plus API tests using `node:test`.
- GitHub Actions CI running lint, frontend and API builds, API tests and browser
  tests on pull requests and pushes to `main`.
- Weekly Dependabot updates for npm packages and GitHub Actions.
- Repository documentation: README, CI notes, `SECURITY.md` placeholder and
  `CODEOWNERS`.

### Changed

- Product renamed from "Catatoile" to "Catatouille", including the SQLite file
  name and branding.
- Dashboard refined into a quieter, list-first kitchen layout.
