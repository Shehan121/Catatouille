# Contributing to Catatouille

Thanks for helping. Catatouille is a small, local-first kitchen assistant: a
React frontend, a Node HTTP API and SQLite storage. This guide covers how work
moves from an idea to `main`.

## Before you start

- **Small fixes and documentation** can go straight to a pull request.
- **Anything that changes behaviour** should start as an issue using the Feature
  request template (Goal + Acceptance criteria). Check the
  [improvements log](https://github.com/Shehan121/Catatouille/discussions/43)
  and existing issues first so we do not track the same idea twice.
- **Security problems** must not be filed publicly — use the Security tab.

## Local setup

Requires Node.js 22.13 or newer (`.nvmrc` pins the major version).

```bash
npm install
npm run dev        # frontend on the Vite server
npm run dev:api    # pantry API on 127.0.0.1:3001, in a second terminal
```

The Vite server proxies `/api` to the API. SQLite data is written to
`data/catatouille.sqlite`; set `DATABASE_PATH` to use another file.

## Checks before you push

```bash
npm run lint
npm run build
npm run build:api
npm run test:api
npm run test:e2e   # requires: npx playwright install chromium
```

CI runs the same checks on every pull request, plus CodeQL. A pull request that
skips a check should say why in its description.

## Branches and commits

Branch from `main` and use a prefix that matches the change:

| Prefix | Use for |
| --- | --- |
| `feature/` | New user-facing behaviour |
| `fix/` | Corrections to existing behaviour |
| `chore/` | Tooling, configuration, dependencies |
| `docs/` | Documentation only |

Commit messages are written in the imperative mood and describe the reason for
the change, not just the files touched:

```text
Add saved recipes with SQLite persistence

Saved ids live in their own table so the shortlist survives restarts, and the
API resolves them against the catalog so removed recipes do not break the view.
```

Keep each commit reviewable on its own; avoid mixing formatting churn with
behavioural changes.

## Pull requests

`main` is protected: every change, including for administrators, goes through a
pull request. Use the pull request template and:

1. Link the issue with `Closes #NN` so it closes on merge.
2. Request a review — `CODEOWNERS` adds `@Shehan121` and `@Bihandu-De-Silva`
   automatically.
3. Keep the description honest about what was verified and what was not. If the
   Docker stack was not built, say so.
4. Squash when merging so the commit history stays one change per line.

## Testing expectations

| Change | Expected coverage |
| --- | --- |
| API route or validation | `node:test` case in `server/test/api.test.ts` |
| Suggestion or reminder logic | `server/test/services.test.ts` |
| User flow in the interface | Playwright spec in `e2e/` |
| Documentation or configuration | No test, but say how you checked it |

Every Playwright spec shares one in-memory API, so specs run one worker at a
time. Do not reintroduce parallel spec files without isolating their data.

## Accessibility and interface conventions

- Every control needs an accessible name; icon-only buttons use `aria-label`.
- Dialogs keep focus inside, close on Escape and return focus to the trigger.
- Do not hide focus outlines. Use the existing `:focus-visible` styles.
- Announce asynchronous results with `role="status"` or `role="alert"`.
- Check the layout at a narrow viewport before requesting review.

## Code and data conventions

- TypeScript everywhere; keep shared domain types in `src/types.ts` and the
  matching server shapes beside the store they belong to.
- Validate every request body with the Zod schemas in `server/src/schemas.ts`.
- Never commit `data/*.sqlite`, build output (`dist/`, `server/dist/`) or
  credentials. They are already gitignored — keep it that way.

## Documentation

Update the README when commands, endpoints or project structure change.
Deployment changes belong in [docs/deployment.md](docs/deployment.md), and
user-visible changes should be noted in [CHANGELOG.md](CHANGELOG.md).

## Licensing of contributions

Catatouille is released under the [MIT License](LICENSE). By opening a pull
request you agree that your contribution is provided under the same license.

## Reporting problems

- Bugs: use the Bug report template and include reproduction steps.
- Ideas: post in [Discussions](https://github.com/Shehan121/Catatouille/discussions).
- Conduct concerns: see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
