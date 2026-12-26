# ILoveTokens

Prompt optimization studio with deterministic TypeScript compression algorithms, interactive sentence-graph overrides, semantic retention auditing, reversible transformation traces, PostgreSQL persistence, and optional Google Gemini distillation.

[![Node.js 26 LTS](https://img.shields.io/badge/Node.js-26_LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma 6](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Overview

ILoveTokens reduces LLM prompt token usage without stripping hard constraints, numeric thresholds, output formats, negation polarity, or executable code. Every optimization pass runs deterministically in TypeScript with no external API key required. Optional Google Gemini integration adds structured prompt distillation and provider-confirmed token counting.

```mermaid
flowchart LR
    UI["React + Vite Studio<br/>(client)"] -->|REST / JSON| API["Express 5 + Zod API<br/>(server)"]
    API --> ENG["TypeScript Optimization Engine<br/>Trie · Code · Few-Shot · TextRank · Loop"]
    ENG --> RET["Semantic Retention Audit"]
    ENG -.->|Optional| GEM["Gemini API<br/>(@google/genai)"]
    API --> DB[("PostgreSQL 16<br/>via Prisma ORM")]
```

## Features

| Category | Capability |
| --- | --- |
| **Editing & Diff** | Side-by-side original vs optimized prompt editor, sample presets, and inline word-level LCS diff highlighting |
| **Lexical Compression** | Word-level Trie filler removal (153 rules, 443 nodes) skipping fenced code, inline code, quoted literals, and URLs |
| **Code Compression** | Lexer-based comment stripping outside strings, directive preservation (`@ts-`, `eslint-`, `TODO:`, `IMPORTANT:`, `MUST`), JSON minification, and indentation-safe whitespace folding |
| **Few-Shot Pruning** | Detects `Example N:`, `<example>`, `Input:/Output:`, `User:/Assistant:`, and `Q:/A:` blocks and retains diverse, high-density anchors |
| **Graph Ranking** | TF-IDF cosine similarity graph with power-iteration PageRank (`d = 0.85`), role classification, and critical-rule protection |
| **Manual Overrides** | Interactive SVG sentence relationship graph with weighted edge inspection and per-node **Pin / Auto / Drop** overrides |
| **Bounded Loop** | `Plan → Act → Observe → Reflect` optimizer that rolls back transformations increasing tokens or violating the retention floor |
| **Semantic Retention** | Weighted audit across constraints, numbers/thresholds, output formats/keys, code identifiers, negations, and lexical coverage |
| **Optional AI Mode** | Structured distillation and `countTokens` confirmation via `@google/genai`, with graceful fallback when `GEMINI_API_KEY` is unset |
| **Cost & Latency** | Per-call and per-10k-call cost comparison, prefill latency estimates, and engine runtime across 7 models |
| **Reversible Trace** | Step-by-step transformation log with diff highlights and persistent **Reverse / Re-apply** toggles |
| **Persistence & Analytics** | PostgreSQL-backed optimization history, reusable prompt library, activity series, and technique savings breakdown |
| **SDK / API Export** | Generates snippets for Gemini SDK (TS), OpenAI SDK (TS), Anthropic SDK (TS), Fetch REST (JS), and cURL |

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS 4, Lucide Icons |
| Backend | Node.js 26 LTS, Express 5, TypeScript, Zod |
| Database | PostgreSQL 16, Prisma ORM 6 |
| AI (optional) | Google Gemini API (`@google/genai`) |
| Infrastructure | Docker Compose, `node:26-alpine`, `nginx:1.27-alpine`, `postgres:16-alpine` |

## Token Counting Semantics

- **`estimated`** — Local deterministic BPE-inspired heuristic (`ilovetokens-bpe-heuristic-v1`). Used by default when no provider confirmation is requested or available.
- **`provider_confirmed`** — Returned only when the Gemini `countTokens` API confirms both the original and optimized prompts using a configured `GEMINI_API_KEY`.

Every view, API response, and exported snippet header displays the token source explicitly.

## Quick Start (Docker Compose)

```bash
git clone https://github.com/hsk-27/ilovetokens.git
cd ilovetokens
cp .env.example .env
docker compose up --build -d
```

| Service | URL |
| --- | --- |
| Web Studio | `http://localhost:5173` |
| Backend API | `http://localhost:4000` |
| PostgreSQL | `localhost:5433` (configurable via `POSTGRES_PORT`) |

Seed sample prompts and baseline optimization runs (optional):

```bash
cp .env.example server/.env
npm --prefix server install
npm run db:seed
```

## Local Development

**Prerequisites:** Node.js `>=26.0.0`, npm, and PostgreSQL 16 (local or `docker compose up -d postgres`).

```bash
cp .env.example .env
cp .env.example server/.env

npm --prefix server install
npm --prefix client install

npm run db:generate
npm run db:push
npm run db:seed
```

Start the API server and frontend in separate terminals:

```bash
npm run dev:server
npm run dev:client
```

Build both packages for production:

```bash
npm run build
```

## Environment Variables

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `POSTGRES_USER` | `postgres` | No | PostgreSQL user for Docker Compose |
| `POSTGRES_PASSWORD` | `postgres` | No | PostgreSQL password for Docker Compose |
| `POSTGRES_DB` | `ilovetokens` | No | PostgreSQL database name for Docker Compose |
| `POSTGRES_PORT` | `5433` | No | Host port mapped to PostgreSQL port `5432` |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/ilovetokens?schema=public` | Yes (local) | Prisma PostgreSQL connection string |
| `PORT` | `4000` | No | Express API port |
| `NODE_ENV` | `development` | No | Runtime mode (`development`, `production`, `test`) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | No | Allowed CORS origin |
| `GEMINI_API_KEY` | `""` | No | Enables Gemini distillation and `countTokens` |
| `GEMINI_MODEL` | `gemini-2.5-flash` | No | Default Gemini model for optional distillation |
| `VITE_API_URL` | `http://localhost:4000` | No | Backend base URL injected into Vite builds |

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status, database connectivity, and Gemini configuration state |
| `GET` | `/api/models` | Model pricing and latency estimation catalog |
| `POST` | `/api/optimize` | Execute optimization pipeline; optionally persist run to PostgreSQL |
| `POST` | `/api/optimize/recompute` | Recompute statelessly with manual overrides or disabled techniques |
| `POST` | `/api/optimize/distill` | Optional Gemini structured distillation with graceful fallback |
| `POST` | `/api/tokens/count` | Return estimated or Gemini-confirmed token count |
| `POST` | `/api/export` | Generate SDK/API snippet (`gemini-ts`, `openai-ts`, `anthropic-ts`, `fetch-js`, `curl`) |
| `GET` | `/api/dashboard` | Aggregated activity series, savings totals, and technique breakdown |
| `GET` | `/api/runs` | List persisted optimization runs (`search`, `limit`, `savedPromptId`) |
| `GET` | `/api/runs/:id` | Retrieve a run with ordered transformation steps |
| `PATCH` | `/api/runs/:id` | Update run title or linked saved prompt |
| `POST` | `/api/runs/:id/toggle-step` | Reverse or re-apply a transformation step and persist updated state |
| `DELETE` | `/api/runs/:id` | Delete an optimization run |
| `GET` | `/api/prompts` | List saved prompts (`search`, `category`) |
| `POST` | `/api/prompts` | Create a saved prompt template |
| `PATCH` | `/api/prompts/:id` | Update a saved prompt template |
| `DELETE` | `/api/prompts/:id` | Delete a saved prompt template |

## Repository Layout

```text
ilovetokens/
├── .github/
│   ├── ISSUE_TEMPLATE/       # Bug report & feature request templates
│   ├── workflows/ci.yml      # Node.js 26 build & typecheck CI
│   └── pull_request_template.md
├── client/                   # React 19 + Vite + Tailwind CSS frontend
│   ├── src/components/       # Studio, Diff, SentenceGraph, Trace, Retention, Export, History, Dashboard
│   └── src/data/             # Built-in sample prompts
├── server/                   # Node.js 26 + Express 5 + Prisma backend
│   ├── prisma/               # PostgreSQL schema and seed script
│   └── src/
│       ├── engine/           # Deterministic TS algorithms, Gemini adapter, exporter
│       └── routes/           # REST API route handlers
├── .env.example
├── CONTRIBUTING.md
├── docker-compose.yml
├── LICENSE
└── package.json
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT License](LICENSE)
