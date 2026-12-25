# ADR 0002: Supabase SQL Migrations Are the Only Schema Source of Truth

## Status
Accepted

## Context
A Python backend using SQLAlchemy models could use Alembic to manage schema, but this project's database lives in Supabase, which has its own first-class SQL migration workflow (`supabase/migrations/*.sql`, applied via the Supabase CLI). Running both would create two competing histories of the same schema and an easy way for them to drift.

## Decision
`supabase/migrations/` is the single source of truth for schema. Every change — tables, constraints, triggers, RLS policies — is a new numbered `.sql` file there. `api/app/db/` contains SQLAlchemy models that **mirror** this schema for typed query access inside FastAPI, but they do not generate or own migrations. No Alembic is installed.

## Consequences
Schema changes are reviewed as plain SQL, which also makes RLS policies and triggers (e.g. the demo/real data isolation trigger on `ohlcv`) explicit and auditable rather than hidden behind an ORM migration DSL. The cost is that SQLAlchemy models must be kept in sync by hand — acceptable at this project's size.
