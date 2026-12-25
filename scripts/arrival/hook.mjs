// The burn that arrives through contracts/stellar-arrival. The builder lives in the SDK
// (packages/sdk/src/arrival), so scripts and apps cannot disagree about the bytes. Build it first:
//   pnpm --filter @xebra/sdk build
export { buildArrivalBurn, buildArrivalHook } from "../../packages/sdk/dist/arrival/index.js";
