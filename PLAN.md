# IntelliGIS Marine — MVP Build Plan

> Goal: the most investor-impressive MVP of IntelliGIS Marine, faithful to the
> *intelliGIS_Marine_Shenzhen_2026* pitch deck. Every major claim in the deck should
> be something an investor can **see working** in a live demo, within ~5 minutes.

---

## 1. What the deck promises → what the MVP proves

| Deck claim (slide) | MVP proof point |
| --- | --- |
| "Ask the ocean a question in plain language" (1, 5) | Conversational **Marine Analyst** panel; EN + 中文 queries |
| LLM plans, deterministic engine executes (4, 6, 7) | Visible 5-stage **Spatial Reasoning Engine**: Semantic parse → Plan synthesis (DAG) → Static validation → Execution → Uncertainty & lineage |
| Horizontal + vertical datums (4, 8) | Validation stage shows WGS84 → CGCS2000 and chart datum / LAT → MSL harmonisation with real offsets |
| 4D fusion lat/lon/depth/time (8) | Data Fabric panel: 20 connectors, resolution, epoch, datum, staleness flags; time scrubber + bathymetry depth |
| Verifiable & auditable (4, 6, 7) | Every result ships its replayable pipeline JSON, lineage graph and Monte-Carlo confidence bound |
| Storm-surge exposure (5, 7, 11) | **Real** bathtub-with-connectivity inundation on real SRTM/GEBCO elevation tiles + asset exposure ranking |
| Offshore wind siting MCDA (5, 11) | H3-indexed multi-criteria suitability with live weight sliders + rank-stability confidence |
| MPA loitering detection (5, 11) | AIS stop/move segmentation + point-in-polygon dwell analysis over a 30-day archive |
| Port operations (11) | Berth utilisation and anchorage wait from AIS trajectories at Yantian / Shekou |
| Marine digital twin (5, 25) | Live Shenzhen twin: animated AIS fleet, buoys/tide gauges with live readings, 3D bathymetric relief |
| Autonomous ocean agents (4, 9, 25) | Monitoring agents that raise alerts unprompted (MPA intrusion, dark vessel, surge watch, congestion) |
| Automatic marine cartography (5) | One-click PDF report: map with legend, north arrow, scale, datum note, findings, pipeline, lineage |
| Embeddable API (5, 6) | Real `POST /api/v1/plan` endpoint + Developers page with live "try it" |
| Shenzhen localisation (12, 16) | Shenzhen-first geography, CGCS2000 native, bilingual UI toggle |
| Honesty / pre-revenue (17, 20) | Clear provenance chips: which feeds are real vs simulated in this demo build |

## 2. Product surfaces

1. **Landing page `/`** — investor narrative: hero ("Ask the ocean a question"), animated ocean
   contours, deck stats (¥540.9B, ¥106.1B, 14.7%, Top-4 port, 10× faster), how the engine works,
   three lead applications (deep-link straight into the console with the query pre-filled),
   architecture stack, why Shenzhen, team, CTA.
2. **Marine Console `/console`** — the product. Layout:
   - **Top bar**: brand, twin selector (Shenzhen Marine Twin), simulation clock with play/speed,
     live ingest ticker, EN/中文 toggle, Guided Demo, Export report.
   - **Left rail** (tabs): Layers · Data Fabric (20 connectors) · Agents (live alerts).
   - **Centre**: MapLibre map + deck.gl overlay (AIS trails, vessels, H3 hexes, inundation raster,
     MPAs, channels, berths, buoys). 2D / 3D twin toggle with exaggerated bathymetric terrain.
     HUD: cursor lat/lon, depth/elevation, datum badge, legend.
   - **Bottom**: 24 h timeline with tide curve, alert markers and playhead.
   - **Right**: Marine Analyst chat. Each answer is an **Analysis Card**: stage stepper, DAG graph,
     validation checks, headline metrics, ranked table, chart, confidence gauge, lineage, actions.
3. **Guided Demo (autopilot)** — one button runs the whole pitch: fly-in → live twin → surge →
   wind siting → MPA loitering → agent alert, with captions. Built for stage presentations.
4. **Developers `/developers`** — API reference, curl/TypeScript samples, live request console,
   operator library, benchmark targets (clearly labelled as internal targets).

## 3. Technical architecture (mirrors deck slide 6)

```
Presentation      Next.js App Router · React 19 · Tailwind v4 · MapLibre GL 5 · deck.gl 9
AI orchestration  /api/v1/plan → NVIDIA NIM / OpenAI (if key) else deterministic intent parser
Reasoning engine  src/lib/engine: parser → planner (DAG) → validator → executor → uncertainty
Data fabric       src/lib/fabric: DEM tiles, AIS, sensors, registries — each with CRS/datum/epoch metadata
Connectors        AWS Terrain Tiles (SRTM + GEBCO/ETOPO bathymetry, real), CARTO/OSM basemap (real),
                  AIS / buoys / tide gauges / wind reanalysis (seeded simulation in demo build)
```

**Key principle (deck): the LLM never computes geometry.** The LLM (or fallback parser) only
produces `{intent, params}`; plan synthesis, validation and execution are deterministic TypeScript.

### Operator library — 12 R1 primitives
`load`, `reproject`, `harmonize_datum`, `surge_model`, `inundate`, `intersect`, `segment_stops`,
`within`, `h3_aggregate`, `mcda`, `cluster`, `rank`.

### Analyses (deterministic, executed in the browser)
- **Storm surge**: return-period water level (10/50/100/200-yr) + SLR → datum harmonised →
  connected-flood-fill over stitched z11 terrain tiles → asset intersection → exposure ranking.
  Confidence = share of asset classifications stable under ±σ water-level perturbation.
- **Offshore wind siting**: H3 res-7 grid → depth (bathymetry), wind resource (reanalysis sample),
  shipping density (AIS H3 counts), ecological constraint (MPAs, coral buffers), channel exclusions →
  weighted MCDA → cluster to sites → capacity estimate. Confidence = Monte-Carlo rank stability.
- **MPA loitering**: 30-day AIS archive → stop/move segmentation → within(MPA) → dwell > N h → rank.
- **Port operations**: AIS stops within berth / anchorage polygons → utilisation & wait times.
- **Dark vessels**: AIS transmission gaps > N h inside the monitored zone.

### State
Zustand store: language, sim clock, layer toggles, chat/analysis runs, active result, alerts,
selection, camera requests, guided-demo step.

## 4. Visual design
- Brand from the deck: navy `#0B1D3A`, deep teal `#00877B`, bright teal `#2DD4BF`, alert red `#C42B2B`.
- Dark "ops-centre" glassmorphism, subtle grid/scanline textures, glowing teal accents.
- Abundant tasteful motion: animated vessel trails, pulsing buoys, stage-by-stage pipeline
  reveals, DAG edges drawing in, counters ticking up, alert toasts, camera fly-throughs.

## 5. Build order
1. Scaffold Next.js + deps; theme + layout.
2. Geography registry for Shenzhen (bays, ports, berths, MPAs, channels, buoys, assets).
3. Simulation: seeded AIS (24 h live + 30-day archive), tide/buoy series, wind field.
4. Data fabric incl. real terrain-tile stitching and decoding.
5. Engine: parser, planner, validator, executor, operators, uncertainty, lineage.
6. Console UI: map + overlay, left rail, analyst panel, analysis cards, timeline, agents.
7. Export (PDF report, pipeline JSON), API route, Developers page.
8. Landing page, guided demo, i18n.
9. Verify: typecheck, lint, production build, browser walkthrough of all flows.

## 6. Out of scope (stated honestly in-app)
Real licensed AIS/satellite feeds, authentication, persistence, multi-tenant backend, PRC stack.
