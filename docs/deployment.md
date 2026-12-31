# Deploying Catatouille on a home server

This guide covers running Catatouille on a single machine you control, with the
pantry API kept private and SQLite data stored on disk.

## Read this first

The pantry API has **no authentication and no accounts** (see issue #13). Anyone
who can reach `POST`, `PATCH` or `DELETE /api/pantry` can change or delete the
whole pantry. Because of that:

- The stack below publishes nginx on `127.0.0.1` only, and never exposes the API port.
- The API container listens on `0.0.0.0` **inside the compose network** so nginx can reach it. No host port is mapped to it.
- Reaching the app from another device means deliberately changing the bind address. Do that only with a security plan (below), and preferably after authentication lands.

## Requirements

- Docker Engine with the Compose plugin, or Node.js 22.13+ for the non-Docker path
- About 200 MB of disk for images, plus your pantry database
- A machine that is on when you want to add or read pantry items

## Docker Compose deployment

```bash
git clone https://github.com/Shehan121/Catatouille.git
cd Catatouille
docker compose -f deploy/docker-compose.yml up -d --build
```

`deploy/docker-compose.yml` runs two services:

| Service | Purpose | Exposure |
| --- | --- | --- |
| `web` | nginx serving the built frontend, proxying `/api/` to the API | `127.0.0.1:8080` |
| `api` | Node.js pantry API, SQLite at `/data/catatouille.sqlite` | compose network only |

Open <http://127.0.0.1:8080>.

The named volume `catatouille-data` holds the database, so rebuilding images
never touches your pantry. The volume is not deleted by `docker compose down`;
only `docker compose down -v` removes it, and that deletes your data.

## Health checks

Both services define container health checks, and the API only reports healthy
when it can read its database:

```bash
docker compose -f deploy/docker-compose.yml ps
curl -fsS http://127.0.0.1:8080/api/health
```

A healthy API answers `200` with:

```json
{ "status": "ok", "database": "ok", "uptimeSeconds": 42 }
```

If the database is unreadable it answers `503` with `"status": "unavailable"`,
which marks the container unhealthy and blocks `web` from starting until it
recovers.

## Backups

`deploy/backup.sh` takes a consistent snapshot while the API is running, using
SQLite's online backup mode:

```bash
DATABASE_PATH=/var/lib/catatouille/catatouille.sqlite \
BACKUP_DIR=/var/backups/catatouille \
deploy/backup.sh
```

With Docker, run it against the volume:

```bash
docker run --rm \
  -v catatouille-data:/data:ro \
  -v /var/backups/catatouille:/backups \
  alpine sh -c 'apk add --no-cache sqlite >/dev/null && sqlite3 /data/catatouille.sqlite ".backup /backups/catatouille-$(date -u +%Y%m%dT%H%M%SZ).sqlite"'
```

Schedule it (for example daily at 02:30) and keep copies off the machine:

```cron
30 2 * * * cd /opt/catatouille && docker run --rm -v catatouille-data:/data:ro -v /var/backups/catatouille:/backups alpine sh -c 'apk add --no-cache sqlite >/dev/null && sqlite3 /data/catatouille.sqlite ".backup /backups/catatouille-$(date -u +%Y%m%dT%H%M%SZ).sqlite"' >> /var/log/catatouille-backup.log 2>&1
```

Verify a backup periodically by restoring it somewhere harmless and checking
that `/api/pantry` returns your items.

### Restore

Stop everything that writes to the database, then replace the file:

```bash
docker compose -f deploy/docker-compose.yml down

docker run --rm -v catatouille-data:/data -v /var/backups/catatouille:/backups alpine \
  sh -c 'cp /backups/catatouille-2026-12-07T023000Z.sqlite /data/catatouille.sqlite && chown 1000:1000 /data/catatouille.sqlite'

docker compose -f deploy/docker-compose.yml up -d
```

The API runs as the `node` user (uid 1000) in the container, so the restored
file must stay owned by that user or SQLite will fail to open it. For the
non-Docker install, keep the file owned by the `catatouille` service user and
run `sqlite3 catatouille.sqlite 'PRAGMA integrity_check;'` after copying.

## Updating

1. Take a backup first. There are no schema migrations yet (tracked in #39), so an update that changes the schema relies on a good backup.
2. `git pull`
3. `docker compose -f deploy/docker-compose.yml up -d --build`
4. `curl -fsS http://127.0.0.1:8080/api/health`
5. Open the app and confirm your pantry still lists its items.

To roll back, check out the previous commit, rebuild, and restore the backup
taken in step 1 if the database shape changed.

## Non-Docker install with systemd

```bash
sudo useradd --system --home /opt/catatouille --shell /usr/sbin/nologin catatouille
sudo mkdir -p /opt/catatouille /var/lib/catatouille
sudo chown -R catatouille:catatouille /opt/catatouille /var/lib/catatouille

sudo -u catatouille git clone https://github.com/Shehan121/Catatouille.git /opt/catatouille
cd /opt/catatouille
sudo -u catatouille npm ci
sudo -u catatouille npm run build
sudo -u catatouille npm run build:api

sudo cp deploy/catatouille-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now catatouille-api
```

Serve `dist/` with nginx or Caddy and proxy `/api` to `127.0.0.1:3001`; the
service unit already binds the API to loopback. `deploy/nginx.conf` is a
working example — replace the `proxy_pass` target with `127.0.0.1:3001` and
drop the Docker DNS name.

Check it:

```bash
systemctl status catatouille-api
curl -fsS http://127.0.0.1:3001/api/health
journalctl -u catatouille-api -n 50
```

## Exposure plan (LAN or internet)

Keep the default loopback binding unless all of the following are true:

- [ ] Authentication and household isolation from #13 are implemented, or the host is only reachable from a trusted device over a VPN.
- [ ] TLS terminates at a reverse proxy and HTTP redirects to HTTPS.
- [ ] The proxy sets security headers and a request-size limit (the API already rejects bodies over 16 KB).
- [ ] The API port is never published; only the proxy is reachable.
- [ ] Rate limiting is configured at the proxy.
- [ ] Backups run and have been restored successfully at least once.
- [ ] The host firewall only allows the proxy's port.

Once those hold, bind the proxy to the LAN interface instead of loopback, for
example `ports: ['192.168.1.20:8080:80']`, rather than `0.0.0.0`.

A minimal Caddy front end for TLS:

```caddyfile
pantry.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `web` exits because `api` is unhealthy | `docker compose logs api`; the database file or volume permissions are the usual cause |
| Health returns 503 | The SQLite file is missing or not writable by uid 1000 |
| App loads but data is empty | `DATABASE_PATH` points somewhere other than the mounted volume |
| Recipes ignore equipment | `/api/equipment` state is stored server-side; check `GET /api/health` first, then the equipment panel |
