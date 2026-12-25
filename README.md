# StageManifest

Purpose-built, self-hosted AV equipment inventory, event pack-list, and exact cable/RF readiness web application.

## Highlights

- **Zero-Runtime-Dependency Node 26 Backend:** Embedded `node:sqlite` (WAL, hot online backups, forward-only migrations), scrypt auth with 30-day sliding cookies + scoped Bearer tokens, CSRF & trusted-proxy CIDR enforcement, and content-addressed attachment storage.
- **Exact Domain Solvers (`@stagemanifest/core`):**
  - Edmonds-Karp max-flow bipartite cable, accessory, power, and wireless RF readiness solver.
  - Sweep-line concurrency conflict detection, overdue checks, and loose-bulk trunk warnings.
  - Hierarchical containers & racks with cycle/depth guards and recursive weight/value rollups.
  - Exact integer-cent money, integer-gram weights, and canonical UTC timestamps.
  - Native 1D Code128 SVG barcode labels, `.wss-speaker.json` / `.gll` speaker acoustics, and embedded `WebStagePlot` & `WebSpeakerSim` event workspaces (`STAGEPLOT_APP_URL` / `SPEAKERSIM_APP_URL`).
- **Lightweight Lit PWA (`app/`):** Light + dark `light-dark()` theme, HID barcode scanner support, printable pack sheets & Code128 label sheets, and read-only venue offline pinning (cost-free IndexedDB + Cache Storage).
- **AI Enrichment & MCP (`@stagemanifest/mcp`):** Stdio MCP server + `sm-cli` for agent-assisted model enrichment with 3-way stale detection and per-key admin approval.

## Documentation

- [User Guide](docs/user-guide.md)
- [First Gig Walkthrough](docs/tutorials/first-gig-walkthrough.md)
- [Self-Hosting Guide](docs/self-hosting.md)
- [REST API Reference](docs/api/rest-api.md)
- [Implementation Blueprint](docs/design/implementation-plan.md)

## Development Commands

```bash
npm run typecheck     # Typecheck all workspaces & tools
npm run lint          # ESLint + architectural DAG checks
npm test              # Vitest unit & integration suite
npm run build:app     # Production Vite build (app/dist)
npm run server        # Start StageManifest HTTP server
```
