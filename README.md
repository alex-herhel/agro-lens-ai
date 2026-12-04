# AgroLens
<img width="1906" height="956" alt="Снимок экрана — 2026-12-04 в 22 31 54" src="https://github.com/user-attachments/assets/9020b57f-23e7-44b9-9330-c1741683d19b" />

Geo-AI agronomy assistant: draw a field on the map, and an LLM agent calls
read-only MCP tools (soil, agro-climate, crop suitability) built on free open data.

The map is focused on Ukraine: pick any of the 24 oblasts or Crimea, and the map zooms to it,
outlines it and dims everything outside.

> Status: three read-only tools run end to end (map selection → MCP tools → Claude agent → answer with charts). The server holds no API key: visitors analyze for free without AI or bring their own Anthropic key.

## Tools (MCP, read-only)

| Tool                | Data                                                                                                                   | Output                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `score_suitability` | combines climate and soil with crop profiles (winter wheat, spring barley, maize, sunflower, soybean, winter rapeseed) | 0–100 score, FAO-style class, limiting factors; ranking chart or factor chart                           |
| `get_agroclimate`   | ERA5 reanalysis via Open-Meteo, last 5 complete years                                                                  | temperature, precipitation, ET0, water balance, GDD, frost-free period, heat/frost days; monthly charts |
| `get_soil`          | SoilGrids 2.0 (ISRIC)                                                                                                  | topsoil pH, organic carbon, texture class, CEC, N, bulk density; texture chart                          |

Suitability scores are an indicative screening with generic thresholds, not a calibrated agronomic model.
Water is scored as the rain-fed balance over each crop's growing months (rain − reference ET0, seasons mirrored south of
the equator), not annual rainfall, so wet winters cannot hide a dry summer.

## How it works

1. Draw a field on the map.
2. **Analyze without AI** (free): calls the tools directly and shows the data and charts.
3. **Ask the assistant** with your own Anthropic API key: Claude (Opus 5.5) decides which tools to call,
   the server runs them through an in-process MCP server, and the answer streams back. Tool charts go straight
   to the UI; the model only receives short text summaries.

## Run locally

Requires Node.js 24+.

```bash
npm install
npm run dev      # API on http://127.0.0.1:8787, web on http://127.0.0.1:5173
npm start        # production-like: builds the web app and serves it from the API server with strict CSP
npm run check    # typecheck + tests
```

## Design principles

- **Zero tokens for visitors.** The server has no API key of its own. Visitors analyze without AI for free,
  or paste their own Anthropic key (browser memory only, passed through per request, never stored or logged).
- **No personal data.** No analytics, cookies or tracking; logs contain no IPs, hostnames, headers or keys.
- **Untrusted tool output.** Tools are read-only and allowlisted; everything is validated with zod.
- **Charts bypass the LLM.** Tools return `{ summary → LLM, charts → UI }`.

## Layout

```
src/web             React + Vite + Tailwind CSS + MapLibre GL + terra-draw
src/server          Fastify API, in-process MCP server
src/shared          geometry helpers used by both sides
src/constants.ts    all constants
src/types.ts        all types
src/schemas.ts      all zod schemas: geometry, ChartSpec, tool results, SSE events, env
scripts             dev runner
```

One package: `npm run build` puts the web app in `dist/web`, which `npm start` serves.

## Data and attribution

Basemap: © [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, data © OpenStreetMap contributors.
Climate: [Open-Meteo](https://open-meteo.com) (ERA5 reanalysis), CC BY 4.0.
Soil: [SoilGrids](https://soilgrids.org) by ISRIC, CC BY 4.0.
Oblast boundaries (`src/web/public/ukraine-oblasts.json`): State Scientific Production Enterprise "Kartographia",
via [OCHA COD-AB Ukraine](https://data.humdata.org/dataset/cod-ab-ukr) (ADM1, valid 2025-09-01), CC BY-IGO;
simplified (~70 m) and rounded to ~11 m.
Satellite: Sentinel-2 cloudless 2020 by [EOX IT Services GmbH](https://s2maps.eu)
(contains modified Copernicus Sentinel data 2020), CC BY-NC-SA 4.0 (non-commercial use).
