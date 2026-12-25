# @xebra/db

The Drizzle schema and Postgres client for the self-hosted container stack
([`docs/architecture.md`](../../docs/architecture.md) §10). Nothing deployed uses it.

## Develop

```bash
docker compose up -d postgres   # from repo root
export DATABASE_URL=postgres://xebra:xebra@localhost:5432/xebra   # docker-compose's credentials
pnpm generate                    # regenerate drizzle/ SQL after a schema.ts change
pnpm migrate                     # apply migrations
```

## Test

```bash
pnpm test                                            # unit-level; DB-backed tests auto-skip
TEST_DATABASE_URL=postgres://xebra:xebra@localhost:5432/xebra pnpm test:integration
```

`src/schema.integration.test.ts` writes and reads back a full corridor and intent, and checks that a
dangling reference is refused. It has been run against a real Postgres.

The schema has ten tables. `relay_jobs` points at `cctp_transfers`, and not the other way round, so the two
tables do not depend on each other in a circle.
