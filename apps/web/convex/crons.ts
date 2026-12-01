import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("prune old rate windows", { minutes: 1 }, internal.rateLimit.pruneOld);

// The public record of transfers: read what is new from the chains. Stellar's RPC keeps about seven
// days of events, so a long outage here is recoverable, but a week of one is not.
crons.interval("refresh transfers record", { minutes: 20 }, internal.transfersRecord.refresh);

export default crons;
