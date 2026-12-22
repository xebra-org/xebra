Not deployed. Part of the intent-layer design.

# @xebra/projector

The Kafka → Postgres projector. It consumes the event backbone and fills `packages/db`'s tables, so `apps/api`, `apps/solver` and `apps/arbiter-service` read projected state. `src/projector.ts` lists what is and isn't projected yet.

See [`docs/architecture.md`](../../docs/architecture.md) §8 for where it sits in the intent-layer design.
