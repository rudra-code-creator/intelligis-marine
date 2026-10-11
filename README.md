# IntelliGIS Marine — R1 MVP

> Ask the ocean a question in plain language.

An AI-native marine GIS: a language model **plans**, a deterministic spatial reasoning engine **computes**.
Every answer ships with its executed pipeline, data lineage and confidence bounds.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

| Route | What it is |
| --- | --- |
| `/` | Investor landing page |
| `/console` | The product: live Shenzhen marine digital twin + Marine Analyst |
| `/console?demo=1` | 60-second autopilot guided demo (captions, camera, live analyses) |
| `/console?q=…` | Deep-link a question (`&lang=zh` for Chinese UI) |
| `/developers` | API docs, live try-it, operator library |
| `POST /api/v1/plan` | `{ "query": "…" }` → typed, validated geoprocessing DAG |

Optional LLM planner (falls back to a deterministic EN/中文 parser when unset) — see `.env.example`:

```
NVIDIA_API_KEY=…      # or OPENAI_API_KEY=…
```

## What runs, and what is simulated

| Live / real | Simulated (seeded, deterministic) |
| --- | --- |
| Terrain + bathymetry (AWS Terrain Tiles, decoded in-browser) | AIS fleet (~170 vessels / 24 h), 30-day MPA and 7-day port archives |
| Basemap (Esri Ocean / Imagery / Dark Gray, CARTO) | Tide gauges, buoys, CTD (harmonics + storm residual) |
| Flood inundation, H3 siting, trajectory analytics — all computed, not canned | Coastal asset registry (~1,400 assets) |
| Regional reference layers (approximate): 48 ports, 23 MPAs, offshore wind farms, oil & gas fields | South China Sea picture from Fuzhou and the Taiwan Strait to the Philippines EEZ, Vietnam, the Gulf of Thailand, Malaysia, Singapore and the Malacca Strait: ~930 extra vessels routed over a sea-lane graph, 31 regional sensors, Typhoon 2618 track/cone (`src/lib/geo/regional.ts`, `src/lib/sim/regional.ts`, `src/lib/sim/typhoon.ts`). Maritime boundary / EEZ claim lines are intentionally not drawn. |

## Five live analyses

1. **Storm surge** — Gumbel return level + SLR → datum-harmonised connected inundation → Monte-Carlo flood probability per asset.
2. **Offshore wind siting** — H3 res-7 multi-criteria scoring, hard exclusions, clustering, rank stability; live weight sliders.
3. **MPA loitering** — stop/move segmentation, point-in-polygon dwell over 30 days.
4. **Port operations** — berth utilisation, calls and anchorage waits from AIS.
5. **Dark vessels** — AIS gap detection after terrestrial + satellite fusion.

## Architecture

```
src/lib/engine      parse → plan (DAG) → validate (CRS + vertical datum) → execute → lineage
src/lib/fabric      DEM loader, inundation, 20-connector catalogue
src/lib/sim         seeded AIS, sensors, assets, agent alerts
src/components      MapLibre + deck.gl twin, console UI, landing
```

Checks: `npm run typecheck`, `npm run lint`, `npm run build`, and the headless engine smoke test
`npx tsx --tsconfig tsconfig.json scripts/smoke-engine.ts`.
