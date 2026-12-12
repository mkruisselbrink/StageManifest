# Tutorial: From Snipe-IT Migration to Your First Gig

This walkthrough takes you from a fresh StageManifest instance to packing and returning your first gig.

## Step 1: Install, Build, Bootstrap & Import

```bash
npm ci
npm run build:app

DATA_DIR=./data npm run cli -- migrate
DATA_DIR=./data npm run cli -- user create \
  --email engineer@example.com \
  --name "Lead Engineer" \
  --role admin \
  --password "change-me-123"

# Optional: import an existing Snipe-IT backup
DATA_DIR=./data npm run cli -- import snipeit /path/to/snipe-it-backup.zip
```

Start the server (`DATA_DIR=./data npm run server`) and sign in at `http://127.0.0.1:3100`.

## Step 2: Organize Containers & Kits

1. Open **Catalog (Models)** and verify your speakers, mixers, racks, and bulk cable pools.
2. Open **Containers & Labels** to confirm mounted rack units and attached speaker bags roll up into their parent containers.
3. Open **Kits → + New Kit** and create a reusable _Acoustic Duo PA_ kit with your main tops, stands, and XLR cables.

## Step 3: Plan a Gig & Check Readiness

1. Open **Events → + New Event**, enter the gig name, venue, and start/end times.
2. On the **Plan & Readiness** tab, click **Apply Kit** to add your _Acoustic Duo PA_.
3. Check the **Cable & RF Readiness** card — any missing XLR runs, power cables, or mismatched wireless bands appear immediately as shortfalls.
4. Check **Availability & Conflicts** to verify no units are double-booked against overlapping events.

## Step 4: Pack, Pin Offline & Return

1. Switch to **Pack & Return** and click **Start Packing** to materialize container child snapshots.
2. Scan each unit's Code128 barcode (or click **Pack**) as it goes into the truck, then advance to **Mark Packed** and **Load Out (On Site)**.
3. Before leaving for a venue with spotty Wi-Fi, click **Pin Offline** to cache the cost-free pack list and manuals locally.
4. Back at the warehouse, scan units back in (**Return**) and click **Mark Returned** to close the event and automatically decrement consumed consumables.
