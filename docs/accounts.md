# Accounts and households

## Approach

People sign in with an email address and a password. The API checks them itself, so
there is no outside sign-in service to set up or pay for, and it works without internet.

| Part | How it works |
| --- | --- |
| Passwords | Hashed with scrypt from Node.js (N=32768, r=8, p=3) and a random salt. At least 10 characters. |
| Sessions | A random token in a cookie that scripts cannot read and other sites cannot send. The database holds only a hash of it. A session lasts 90 days. |
| Guessing | 10 failed attempts per email address, then a 15 minute wait. At most 20 new accounts in 15 minutes. |
| Data | Every account belongs to a household. All pantry, equipment, reminder, recipe, shopping and history data is read and written for that household only. |

Only `GET /api/health`, `/api/session` and `POST /api/accounts` answer without a session.
Everything else answers `401`.

| Request | Purpose |
| --- | --- |
| `GET /api/session` | Who is signed in, and whether new accounts can be created |
| `POST /api/session` | Sign in with `email` and `password` |
| `DELETE /api/session` | Sign out |
| `POST /api/accounts` | Create an account with `email` and `password` |

## Updating a server that already has data

The database is changed on the first start, so make a copy of the file first. An older
version of Catatouille cannot open it afterwards.

**The first account takes over everything already saved.** Create it right after
updating, before anyone else can reach the server.

## Settings

| Variable | Meaning |
| --- | --- |
| `CATATOUILLE_SIGN_UP` | `open` (default) or `closed`. Once everyone has an account, use `closed`. The first account can always be created. |
| `CATATOUILLE_SECURE_COOKIES` | Set to `true` when people open the app over `https`. Not needed if the proxy sends `X-Forwarded-Proto: https`. |

Use `https` for anything beyond your own computer or a trusted home network. Over plain
`http`, others on the network can read passwords and sessions.

## A forgotten password

There is no email service, so there are no reset links. Whoever looks after the server
sets a new password there, which also signs the account out everywhere:

```bash
npm run build:api
npm run account:set-password -- you@example.com
```

Set `DATABASE_PATH` first if the server uses it.

## Not included

- Inviting someone into a household. Until then, a household can share one account.
- Checking that an email address belongs to the person who enters it.
