<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Learned User Preferences

- Wants the MVP optimized to be as impressive as possible to investors.
- Strongly values realistic simulated vessel traffic: no land crossings, curved routes that bend around peninsulas and islands, and plausible traffic density on major lanes (e.g. Malacca Strait, Manila/Luzon).
- Likes the look of Esri basemaps.
- Wants both light and dark mode available throughout the app.

## Learned Workspace Facts

- IntelliGIS Marine is a maritime intelligence GIS console MVP built with Next.js 16 App Router, React 19, TypeScript, Tailwind v4, MapLibre, deck.gl, and zustand.
- Map coverage spans the South China Sea from China up to Fuzhou, Taiwan and Philippine EEZs, Vietnam, Malaysia, Singapore, and the Malacca Strait.
- Simulated AIS is the default vessel source; live AIS is marked experimental and has been unreliable.
- Scripts under `scripts/` are `.mts` files run with `npx tsx`; `scripts/build-sea-routes.mts` generates `src/data/sea-routes.json`, and `check-sim-land.mts` / `check-corridors.mts` validate routes against land.
