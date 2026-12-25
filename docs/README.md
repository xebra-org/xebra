# Internal docs

How Xebra is deployed, governed and designed. Documentation for people who use Xebra or build on it is at
[docs.xebra.exchange](https://docs.xebra.exchange).

## Current

| | |
|---|---|
| [`deploying.md`](./deploying.md) | Setup, variables, costs, and what to watch, including [renewing the Stellar wrapper's storage](./deploying.md#renewing-the-wrappers-storage) |
| [`environments.md`](./environments.md) | The mainnet-only config, what it enforces, and secrets |
| [`GOVERNANCE.md`](./GOVERNANCE.md) | Who can change the contracts, and how fast |
| [`admin-panel.md`](./admin-panel.md) | `/admin`, the console for the Stellar wrapper |
| [`arc-wrapper.md`](./arc-wrapper.md) | The Arc fee wrapper: its state, its routes, and how to add one |
| [`sui.md`](./sui.md) | Sui routes and the relayers |
| [`mcp.md`](./mcp.md) | The MCP server |
| [`i18n/glossary.md`](./i18n/glossary.md) | Terms, tone, and the rules for translations |

## Notes behind the current design

Each was true on the date it gives. Check the code before relying on a figure.

| | |
|---|---|
| [`forwarding-wrapper.md`](./forwarding-wrapper.md) | Why the Stellar wrapper uses Circle's Forwarding Service, and what was measured |
| [`arc-to-stellar-and-sui.md`](./arc-to-stellar-and-sui.md) | How Arc to Stellar and Arc to Sui were built |
| [`usdt0-layerzero.md`](./usdt0-layerzero.md) | Research on USDT0 and LayerZero, from before it was built |
| [`near-intents-destinations.md`](./near-intents-destinations.md) | Which NEAR Intents destinations work, and what 1Click checks |
| [`hyperliquid-withdraw.md`](./hyperliquid-withdraw.md) | How a withdrawal from Hyperliquid reaches each chain |
| [`arc-batched-payouts.md`](./arc-batched-payouts.md) | Several transfers out of Arc in one transaction |

## Not built

| | |
|---|---|
| [`roadmap.md`](./roadmap.md) | What could come after USDC |
| [`intent-layer-plan.md`](./intent-layer-plan.md) | Swaps through intents, and what is left to build |
| [`architecture.md`](./architecture.md) | The original intent design, for the self-hosted stack |

[`archive/`](./archive) holds finished checklists and plans, kept as a record.
