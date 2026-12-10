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
PORT=8080 \
DATA_DIR=/var/lib/stagemanifest \
STATIC_DIR=./app/dist \
PUBLIC_ORIGIN=https://inventory.example.com \
npm run server
```

## Environment Variables

| Variable                  | Default                 | Description                                                                                                                 |
| ------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                    | `127.0.0.1`             | Bind address. Keep on loopback behind a reverse proxy.                                                                      |
| `PORT`                    | `8080`                  | Listening HTTP port.                                                                                                        |
| `DATA_DIR`                | `./data`                | Directory holding `stagemanifest.sqlite` and `uploads/blobs/`.                                                              |
| `STATIC_DIR`              | _(auto)_                | Path to built `app/dist/` static assets.                                                                                    |
| `PUBLIC_ORIGIN`           | `http://127.0.0.1:8080` | Canonical external origin (`https://...` enables `__Host-sm_session` + `Secure` cookies and strict CSRF `Origin` matching). |
| `CLIENT_IP_HEADER`        | _(unset)_               | Optional reverse-proxy header (`cf-connecting-ip`, `x-real-ip`, `x-forwarded-for`).                                         |
| `TRUSTED_PROXY_CIDRS`     | `127.0.0.1/32,::1/128`  | Comma-separated IPv4/IPv6 CIDRs permitted to supply `CLIENT_IP_HEADER`.                                                     |
| `INSTANCE_TIMEZONE`       | `UTC`                   | IANA timezone used for date defaults.                                                                                       |
| `INSTANCE_CURRENCY`       | `USD`                   | ISO-4217 currency code for valuation displays.                                                                              |
| `TURNAROUND_BUFFER_HOURS` | `4`                     | Buffer hours added around event windows for conflict checks.                                                                |
| `MAX_UPLOAD_MB`           | `50`                    | Maximum raw-binary attachment upload size.                                                                                  |

## systemd Deployment

See [deploy/stagemanifest.service.example](../deploy/stagemanifest.service.example) for a hardened bare-`systemd` unit file.

## Hot Backups & Orphan Blob GC

StageManifest uses SQLite's online `backup()` API so you can back up safely while the server is running:

```bash
DATA_DIR=/var/lib/stagemanifest npm run cli -- backup --out /var/backups/stagemanifest --verify
DATA_DIR=/var/lib/stagemanifest npm run cli -- gc-blobs --min-age-minutes 15
```
