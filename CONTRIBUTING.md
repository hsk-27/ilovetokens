# Contributing to ILoveTokens

Thanks for contributing to **ILoveTokens**!

## Development Setup

1. Fork and clone the repository.
2. Copy `.env.example` to `.env` (a `GEMINI_API_KEY` is optional; deterministic optimization runs without it).
3. Start PostgreSQL (via `docker compose up -d postgres` or a local instance matching `DATABASE_URL`).
4. Install dependencies and prepare the database:

```bash
npm --prefix server install
npm --prefix client install
npm run db:generate
npm run db:push
npm run db:seed
```

5. Run the backend and frontend in separate terminals:

```bash
npm run dev:server
npm run dev:client
```

## Before Opening a Pull Request

- Keep all optimization algorithms in TypeScript inside `server/src/engine/`.
- Ensure deterministic optimization continues to work without a `GEMINI_API_KEY`.
- Keep estimated token counts clearly distinguished from provider-confirmed counts.
- Verify both builds pass cleanly:

```bash
npm run build
```

- Never commit `.env` files, API keys, or local database dumps.

## Pull Request Style

- Use focused, readable commits with descriptive messages.
- Briefly summarize what changed and how you verified it in the PR description.
