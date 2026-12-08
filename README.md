# Ledger OrbitFlare Devnet RPC integration

Targeted source installer; run from your current repository to preserve later UI edits. Back up or commit your current tree before installing.

```
python install.py .
npm test
npm run lint
npm run build
```

Set these on the backend Render service only (not the static frontend, never VITE_ variables). Copy actual Devnet URLs from your dashboard; if the provider does not supply Devnet endpoints, use Helius or the public Devnet endpoint instead. Never commit or paste credential-bearing URLs into chat.

```
SOLANA_NETWORK=devnet
RPC_PROVIDER=orbitflare
ORBITFLARE_RPC_URL=<actual HTTPS Devnet URL>
ORBITFLARE_WS_URL=<optional WSS Devnet URL>
```

Existing Helius configurations remain supported using RPC_PROVIDER=helius and HELIUS_RPC_URL. RPC_PROVIDER=public uses the public Devnet endpoint for allowed reads (not Velocity probe). Explicit provider failures do not silently fall back. Existing read-method whitelist, user rate limits, SDK identity checks and read-only signing denial are preserved. The SDK probe continues to poll, so optional WSS configuration does not imply a streaming implementation. Genesis is checked before each proxied RPC call and before SDK initialization. No real or simulated trade engine changes, native order signing, transaction submission, or Mainnet execution. Live verification requires an activated Devnet endpoint and configured backend. Existing browser-side public RPC calls are unchanged.

Verified on local Ledger-mobile-navigation-fixed source snapshot: 227 tests passed including 5 new provider tests; installer repeat-run checked. Not a fresh checkout or production deployment; current GitHub source was inspected, but direct clone is blocked by DNS. Production build and real network connectivity not verified. Apply to latest source and review diff before deploying. 
