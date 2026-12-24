# ILoveTokens

A full-stack prompt optimization studio with deterministic TypeScript algorithms, interactive sentence-graph overrides, reversible transformation traces, semantic retention checks, PostgreSQL history, and optional Gemini API distillation.

![Node.js 26](https://img.shields.io/badge/Node.js-26_LTS-339933?logo=node.js&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

## Features

- **Prompt Editor & Comparison Diff** — Side-by-side original vs optimized prompt editor with inline word-level diff highlighting (`Removed / pruned` vs `Replaced / compacted`).
- **Trie-Based Filler Phrase Removal** — Word-level Trie (`153` rules, `443` nodes) stripping politeness padding, hedges, and verbose transitions while skipping code blocks, inline code, quoted literals, and URLs.
- **Code-Aware Compression** — Lexer-based comment stripping outside string literals, directive preservation (`@ts-`, `eslint-`, `IMPORTANT:`, `MUST`, `TODO:`), JSON minification, and whitespace compaction preserving indentation.
- **Few-Shot Example Pruning** — Detects `Example N:`, `<example>`, `Input:/Output:`, `User:/Assistant:`, and `Q:/A:` blocks and removes redundant examples while keeping diverse, high-density anchors.
- **TextRank / PageRank Sentence Analysis** — TF-IDF cosine similarity graph with power-iteration PageRank (`d = 0.85`), role classification, and critical-element locking.
- **Interactive Sentence Relationship Graph** — SVG graph with role-colored nodes, weighted edges, hover shared-term inspection, and **Pin / Auto / Drop** manual overrides recomputed via the backend.
- **Bounded `Plan → Act → Observe → Reflect` Loop** — Evaluates token delta and semantic retention after each step, rolling back steps that increase tokens or drop below the retention floor.
- **Semantic Retention Checks** — Audits preserved constraints (`MUST`/`NEVER`/`ALWAYS`), numbers/thresholds, output formats/keys, code identifiers, negation polarity, and lexical coverage with warnings and missing-item snippets.
- **Optional Gemini Integration** — Structured prompt distillation and provider-confirmed `countTokens` via `@google/genai` when `GEMINI_API_KEY` is configured. Deterministic mode runs with no API key.
- **Token, Cost & Latency Comparison** — Clearly labels **Estimated tokens** vs **Provider-confirmed** counts, with per-call and per-10k-call cost estimates, prefill latency estimates, and engine runtime across 7 models.
- **Reversible Optimization Trace** — Inspect every step's diff highlights and **Reverse / Re-apply** transformations (persisted in PostgreSQL when attached to a saved run).
- **History & Saved Prompt Library** — Searchable PostgreSQL-backed optimization runs and reusable prompt templates.
- **SDK / API Code Export** — Generates copyable/downloadable snippets for Gemini SDK (TS), OpenAI SDK (TS), Anthropic SDK (TS), Fetch REST (JS), and cURL.
- **Activity Dashboard** — KPI cards, tokens-saved-over-time chart, technique savings breakdown, and recent optimization runs table.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS 4, Lucide Icons |
| Backend | Node.js 26 LTS, Express 5, TypeScript, Zod |
| Database | PostgreSQL 16, Prisma ORM 6 |
| AI (optional) | Google Gemini API (`@google/genai`) |
| Containers | Docker Compose, `node:26-alpine`, `nginx:1.27-alpine`, `postgres:16-alpine` |

## Project Structure

```text
ilovetokens/
├── .github/                  # CI workflow, issue templates, PR template
├── client/                   # React + Vite + Tailwind studio frontend
│   └── src/
│       ├── components/       # Studio panels, SentenceGraph, Trace, Retention, Export, History, Dashboard
│       └── data/             # Built-in sample prompts
├── server/                   # Node.js 26 + Express + Prisma backend
│   ├── prisma/               # schema.prisma and seed.ts
│   └── src/
│       ├── engine/           # Deterministic TypeScript algorithms + optional Gemini adapter + exporter
│       └── routes/           # REST API routes (optimize, runs, prompts, dashboard, export)
├── .env.example
├── docker-compose.yml
└── package.json
```

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   *(Optional: add `GEMINI_API_KEY` to enable Gemini distillation and provider-confirmed token counting.)*

2. Build and start all services:
   ```bash
   docker compose up --build
   ```

3. Open **http://localhost:5173** (API: **http://localhost:4000**, PostgreSQL host port: **5433** by default via `POSTGRES_PORT`).

4. *(Optional)* Seed sample prompts and baseline runs into PostgreSQL:
   ```bash
   npm run db:seed
   ```

## Local Development (Without Containerizing App)

1. Start PostgreSQL (e.g., `docker compose up -d postgres`) and configure `DATABASE_URL` in `.env`.
2. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
3. Generate the Prisma client, push the schema, and seed sample data:
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
4. Start backend and frontend in separate terminals:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/ilovetokens?schema=public` | PostgreSQL connection string for Prisma |
| `POSTGRES_PORT` | `5433` | Host port mapped to PostgreSQL in Docker Compose |
| `PORT` | `4000` | Express server port |
| `NODE_ENV` | `development` | Runtime environment (`development`, `production`, `test`) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for the frontend |
| `GEMINI_API_KEY` | `""` | Optional Gemini API key (deterministic mode works without it) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Default Gemini model for optional distillation |
| `VITE_API_URL` | `http://localhost:4000` | Backend base URL injected into the Vite frontend build |

## API Overview

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Service, database connectivity, and Gemini key status |
| `GET /api/models` | Supported model pricing and latency estimate catalog |
| `POST /api/optimize` | Run optimization pipeline (optionally persists run to PostgreSQL) |
| `POST /api/optimize/recompute` | Recompute statelessly with manual graph overrides / disabled techniques |
| `POST /api/optimize/distill` | Optional Gemini structured distillation (graceful fallback without key) |
| `POST /api/tokens/count` | Deterministic token estimate or Gemini `countTokens` confirmation |
| `POST /api/export` | Generate SDK/API code snippet (`gemini-ts`, `openai-ts`, `anthropic-ts`, `fetch-js`, `curl`) |
| `GET /api/dashboard` | Aggregated activity series, savings totals, and technique breakdown |
| `GET /api/runs`, `GET/PATCH/DELETE /api/runs/:id` | Manage optimization run history |
| `POST /api/runs/:id/toggle-step` | Reverse or re-apply a transformation step and update the stored run |
| `GET/POST /api/prompts`, `PATCH/DELETE /api/prompts/:id` | Manage saved prompt library |

## Notes

- **Estimated vs provider-confirmed tokens:** All local token counts use a deterministic BPE-inspired heuristic and are always labeled **estimated**. Counts switch to **provider-confirmed** only when Gemini `countTokens` confirms both the original and optimized prompts.
- **Optional Gemini API:** When `GEMINI_API_KEY` is unset, deterministic optimization runs normally and Gemini endpoints report graceful fallback metadata instead of failing.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Released under the [MIT License](LICENSE).
