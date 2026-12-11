# Self-Hosting StageManifest

StageManifest runs as a single **Node 26 LTS** process backed by embedded SQLite (`node:sqlite`) and local disk attachment storage — no external database server, Redis, or Docker daemon is required.

## Prerequisites

- **Node.js 26 LTS** (`>=26.0.0 <27.0.0`)
- A reverse proxy terminating HTTPS (Caddy, nginx, Cloudflare Tunnel, etc.)

## Quick Start

```bash
npm ci
npm run build:app

# 1. Initialize the SQLite database
DATA_DIR=/var/lib/stagemanifest npm run cli -- migrate

# 2. Create your initial admin account (no web first-boot setup)
DATA_DIR=/var/lib/stagemanifest npm run cli -- user create \
  --email admin@example.com \
  --name "Admin" \
  --role admin \
  --password "replace-with-strong-password"

# 3. Optional: import an existing Snipe-IT backup ZIP
DATA_DIR=/var/lib/stagemanifest npm run cli -- import snipeit /path/to/snipe-it-backup.zip

# 4. Start the server
HOST=127.0.0.1 \
PORT=3100 \
DATA_DIR=/var/lib/stagemanifest \
STATIC_DIR=./app/dist \
PUBLIC_ORIGIN=https://inventory.example.com \
npm run server
```

## Environment Variables

| Variable                  | Default                           | Description                                                                                                                 |
| ------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                    | `127.0.0.1`                       | Bind address. Keep on loopback behind a reverse proxy.                                                                      |
| `PORT`                    | `3100`                            | Listening HTTP port.                                                                                                        |
| `DATA_DIR`                | `./data`                          | Directory holding `stagemanifest.sqlite` and `uploads/blobs/`.                                                              |
| `DB_PATH`                 | `<DATA_DIR>/stagemanifest.sqlite` | Optional explicit path to the SQLite database file.                                                                         |
| `UPLOADS_DIR`             | `<DATA_DIR>/uploads`              | Optional explicit path to the attachment uploads directory.                                                                 |
| `STATIC_DIR`              | `./app/dist` (auto)               | Path to built `app/dist/` static assets.                                                                                    |
| `PUBLIC_ORIGIN`           | `http://127.0.0.1:3100`           | Canonical external origin (`https://...` enables `__Host-sm_session` + `Secure` cookies and strict CSRF `Origin` matching). |
| `CLIENT_IP_HEADER`        | _(unset)_                         | Optional reverse-proxy header (`cf-connecting-ip`, `x-real-ip`, `x-forwarded-for`).                                         |
| `TRUSTED_PROXY_CIDRS`     | _(unset)_                         | Comma-separated IPv4/IPv6 CIDRs (or path to a CIDR file) permitted to supply `CLIENT_IP_HEADER`.                            |
| `INSTANCE_TIMEZONE`       | Host timezone (or `UTC`)          | IANA timezone used for date/time formatting and event defaults.                                                             |
| `INSTANCE_CURRENCY`       | `USD`                             | ISO-4217 currency code for valuation displays.                                                                              |
| `TURNAROUND_BUFFER_HOURS` | `0`                               | Buffer hours added around event windows for conflict checks.                                                                |
| `MAX_UPLOAD_MB`           | `50`                              | Maximum raw-binary attachment upload size.                                                                                  |

## systemd Deployment

See [deploy/stagemanifest.service.example](../deploy/stagemanifest.service.example) for a hardened bare-`systemd` unit file.

## Hot Backups & Orphan Blob GC

StageManifest uses SQLite's online `backup()` API so you can back up safely while the server is running:

```bash
DATA_DIR=/var/lib/stagemanifest npm run cli -- backup --out /var/backups/stagemanifest --verify
DATA_DIR=/var/lib/stagemanifest npm run cli -- gc-blobs --min-age-minutes 15
```
