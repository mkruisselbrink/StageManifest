<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Embedded WebSpeakerSim Studio, Domain-Grouped Readiness & Model Speaker Cards

Event Detail Acoustic Sim workspace with live `.gll` binary streaming and BoxType selection, cross-app `max()` PA/subwoofer readiness reconciliation, offline `plotSvgs` preview fallback, Model Detail `?view=speaker-card` multi-box `.gll` inspection with admin `Apply Specs to Model` summary caching, and Mode 2 / Mode 3 `<sbus-speaker-acoustics-card>` fallbacks.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-embedded-speakersim.ts`](../../docs/scripts/cuj-embedded-speakersim.ts)
- **Coverage:** 2 journeys · 6 Retina screenshots

---

## CUJ-24 — Event Detail Acoustic Sim Tab, `.gll` Streaming, `max()` PA/Sub Reconciliation & Offline Fallback (`/events/:id?tab=speakersim` & `?tab=plan`)

1. **Live Acoustic Sim (`?tab=speakersim`):** Open `Arena Tour Soundcheck` → **Acoustic Sim** (flex-fill `100dvh` desktop workspace with zero outer page scrollbar and hidden outer doc bar while connected), click **`+ Create Acoustic Sim`**, verify the in-embed `[PA Acoustic Sim ▾] [+] [⋯]` switcher and Fullscreen mode, stream `ev-linearray.gll` into **Event Speakers**, select multi-box `LineArray 110x20` (`gll-boxtype-option-1`) twice (`2 / 2`), place `QSC KS118 Powered Sub` twice (`2 / 1`), and click **Save to StageManifest** (or verify the fallback outer doc bar and stored `plotSvgs` when `SPEAKERSIM_APP_URL` is unconfigured).
2. **Domain-Grouped `max()` PA/Sub Reconciliation:** Switch to **Plan & Readiness** confirming `Stage Plot & Acoustic Sim Model Demands` reconciles `SoundTools LineArray 100` across `stageplot` (2) and `speakersim` (2) via `max(2, 2) = 2` (`OK`, never double-counted to 4) and reconciles `QSC KS118 Powered Sub` via `max(1, 2) = 2` (`Short 1`); click **`+ Add 1 to Event`** to resolve the shortfall.
3. **Offline Fallback Outer Doc Bar & `plotSvgs` Preview:** Pin the event offline via **⋯ → Pin Offline**, switch offline, return to **Acoustic Sim**, and confirm the compact fallback outer doc bar (`⋯` options with `Rev N` / `Rename Sim` / `Delete Sim`) appears alongside stored `derivedExports.plotSvgs` (`<img src="blob:...">`) with `"Offline preview — connect once to load the interactive Acoustic Sim editor"`.

![CUJ-24a Flex-Fill Event Detail Acoustic Sim Tab with In-Embed PA Acoustic Sim ▾ / + / ⋯ Switcher & Placed LineArray .gll](images/cuj24-embedded-speakersim-studio.png)

![CUJ-24b Plan & Readiness max() PA & Subwoofer Domain-Grouped Reconciliation](images/cuj24-speakersim-readiness-reconciliation.png)

![CUJ-24c Event Acoustic Sim Offline Fallback Outer Doc Bar & Stored plotSvgs Preview](images/cuj24-speakersim-offline-fallback.png)

---

## CUJ-25 — Model Detail Multi-Box `.gll` Speaker Card, Summary Caching & Mode 2 / Mode 3 Fallbacks (`/models/:id?tab=files`)

1. **Mode 1 Live `?view=speaker-card` & Admin `Apply Specs to Model`:** Open `SoundTools LineArray 100` → **Files & Acoustics**, verify `<sm-model-acoustics-card>` mounts the live `?embed=1&view=speaker-card` iframe, switch **GLL BoxType** from `LineArray 80x15` (`80° × 15°`) to `LineArray 110x20` (`110° × 20°`), click **Apply Specs to Model**, and verify both `specs_json` (`110` × `20`) and `attachments.metadata_json.acousticSummary` persist in SQLite.
2. **Mode 2 Unconfigured `<sbus-speaker-acoustics-card>` Fallback:** With `SPEAKERSIM_APP_URL` unconfigured on the model response, verify `<sm-model-acoustics-card>` renders `<sbus-speaker-acoustics-card>` directly on the host DOM with the slotted admin **Apply Specs to Model** button.
3. **Mode 3 Offline Read-Only `<sbus-speaker-acoustics-card>` Fallback:** Refresh the pinned event offline bundle, switch offline, navigate to `SoundTools LineArray 100` → **Files & Acoustics**, and verify `<sbus-speaker-acoustics-card>` renders read-only plots without **Apply Specs to Model**.

![CUJ-25a Model Detail Live Multi-Box .gll ?view=speaker-card Preview](images/cuj25-model-speaker-card-live.png)

![CUJ-25b Mode 2 Unconfigured <sbus-speaker-acoustics-card> Fallback with Apply Button](images/cuj25-model-acoustics-mode2-fallback.png)

![CUJ-25c Mode 3 Offline Read-Only <sbus-speaker-acoustics-card> Fallback (No Apply Button)](images/cuj25-model-acoustics-mode3-offline.png)
