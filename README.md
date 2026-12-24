# ILoveTokens

Full-stack prompt optimization studio built with React, TypeScript, Vite, Tailwind CSS, Node.js 26 LTS, Express, Prisma ORM, PostgreSQL, Zod, and optional Gemini API integration.

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` (optional: add `GEMINI_API_KEY` for structured distillation and provider-confirmed token counting).
2. Run:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:5173` (API runs on `http://localhost:4000`).

## Local Development

1. Start PostgreSQL and configure `DATABASE_URL` in `.env` (see `.env.example`).
2. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
3. Generate Prisma client, push schema, and seed sample prompts:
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

## Notes

- Deterministic optimization (Trie filler removal, code-aware compression, few-shot pruning, TextRank/PageRank graph, bounded Plan → Act → Observe → Reflect loop, semantic retention checks) runs entirely in TypeScript without any API key.
- Token counts are clearly labeled **estimated** by default and switch to **provider-confirmed** only when Gemini `countTokens` confirms both original and optimized prompts.
