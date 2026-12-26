# Contributing

Contributions to **ILoveTokens** are welcome.

## Development Setup

1. Fork and clone the repository.
2. Copy `.env.example` to `.env` and `server/.env` (Prisma CLI reads `server/.env` for local commands):
   ```bash
   cp .env.example .env
   cp .env.example server/.env
   ```
3. Start PostgreSQL (`docker compose up -d postgres` or a local instance matching `DATABASE_URL`).
4. Install dependencies, initialize the schema, and optionally seed sample records:
   ```bash
   npm --prefix server install
   npm --prefix client install
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
5. Start backend and frontend dev servers:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

## Standards

- Keep all optimization algorithms in TypeScript under `server/src/engine/`.
- Preserve full deterministic functionality without requiring `GEMINI_API_KEY`.
- Maintain strict separation between `estimated` and `provider_confirmed` token counts.
- Verify both TypeScript builds pass before opening a pull request:
  ```bash
  npm run build
  ```
- Never commit `.env` files, API keys, or local database dumps.

## Pull Requests

- Keep commits focused and scoped to a single change.
- Describe the behavioral change and verification performed in the pull request body.
