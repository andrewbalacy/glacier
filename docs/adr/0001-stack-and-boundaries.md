> Historical decision. In v0.2.0 only the API accesses PostgreSQL. No AI agent is active. See [architecture](../architecture.md).

# ADR 0001: Stack and Service Boundaries

## Status
Accepted

## Context
Glacier needs to demonstrate a real data pipeline, quantitative analytics, and (post-MVP) an AI research agent, inside a monorepo that's fast to build and easy for a reviewer to understand.

## Decision
- **Monorepo**: `web/` (Next.js/TypeScript) and `api/` (Python/FastAPI) in one repository.
- **`web/` owns**: UI, charts, and a thin backend-for-frontend layer. It never performs quantitative calculations.
- **`api/` owns**: market data ingestion, all Pandas/NumPy/SciPy analytics, and (post-MVP) the Claude agent. This is where the quant/AI story lives, which justifies running two deployed services instead of one.
- **Supabase Postgres** is the single source of truth, read by both services.
- Deploy targets: `web/` → Vercel, `api/` → Railway.

## Consequences
Two services add minor operational overhead versus a single Next.js app with serverless functions, but keep the Python analytics/agent code in its natural ecosystem and keep the frontend simple. The boundary is enforced by convention: if logic touches numbers beyond formatting, it belongs in `api/`.
