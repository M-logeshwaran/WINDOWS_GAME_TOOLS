# GameFun Tuning Engine & Adapters (`src/tuning/`)

- `optimizer.ts` — Computes recommended settings based on detected GPU/CPU tier.
- `types.ts` — Shared tuning profile TypeScript interfaces.
- `adapters/` — 12 modular adapters:
  - Engine adapters: `unrealAdapter.ts`, `unityAdapter.ts`, `sourceAdapter.ts`
  - Game adapters: `cyberpunkAdapter.ts`, `eldenRingAdapter.ts`, `godOfWarAdapter.ts`, `gta5Adapter.ts`, `rdr2Adapter.ts`, `spidermanAdapter.ts`, `witcher3Adapter.ts`
  - Registry & types: `registry.ts`, `types.ts`
