# Security Policy

## Supported Versions

Catatouille is currently a local MVP without tagged releases. Only the latest state of the `main` branch receives security fixes.

## Scope and Deployment Warning

In its current form, Catatouille is designed strictly for local, single-household use:

- The HTTP API binds to `127.0.0.1` by default and has **no authentication** or user accounts.
- Pantry and kitchen equipment data is stored locally in a SQLite file (`data/catatouille.sqlite` by default).
- **Do not expose the API beyond localhost** (for example on a LAN interface or the public internet) without adding authentication and transport security first.

## Reporting a Vulnerability

Please report security issues privately through GitHub's private security advisory form rather than opening a public issue:

- <https://github.com/Shehan121/Catatouille/security/advisories/new>

Include steps to reproduce, the affected files or endpoints, and the potential impact. Maintainers aim to acknowledge reports within **3 business days** and will coordinate a fix and disclosure timeline once the issue is confirmed.
