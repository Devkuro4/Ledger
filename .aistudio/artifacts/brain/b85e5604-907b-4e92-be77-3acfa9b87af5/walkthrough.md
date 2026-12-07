# Security Summary

**Reviewed Files**: 64
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| CSV Formula Injection | `src/components/ConnectionsPrivacyPages.tsx` | 115 | Privacy & Trust CSV export used a local quote-only helper instead of formula-prefix escaping, unlike Journal exports. | Medium | Fixed | Removed the shadowed helper and imported `csvCell` from `src/behavioral-ledger.ts`, prefixing leading `=`, `+`, `-`, `@`, tab, and carriage return characters with `'`. |
| Unbounded RPC Proxy Parameters | `server.ts` | 96 | `/api/rpc` checked only base58 string length and allowed arbitrary `params[1]` options or arbitrary `getAccountInfo` addresses while omitting `getSignatureStatuses`. | Medium | Fixed | Routed validation through `rpcAllowed` from `server/api.mjs` (restricting `getAccountInfo` to `PROGRAM`/`MINT`, capping `limit` to `1..15`, requiring `{ commitment: 'confirmed' }`) plus strict `finalized`/`json` constraints for `getTransaction`. |
| Unchecked Supabase Host & Missing API Headers | `server.ts` | 74 | Outbound Supabase auth verification accepted any `SUPABASE_URL` origin without verifying HTTPS `.supabase.co` hosting or blocking redirects, and `/api/*` routes lacked `nosniff` and `no-store` headers. | Medium | Fixed | Added `validatedSupabaseOrigin` requiring `https://*.supabase.co`, `redirect: 'error'` on token checks, per-IP rate buckets for local preview, and global `X-Content-Type-Options: nosniff` + `/api` `Cache-Control: no-store` headers. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `server/api.mjs`, `.env.example` | `GEMINI_API_KEY`, `GROQ_API_KEY`, `HELIUS_RPC_URL`, and `SUPABASE_SERVICE_ROLE_KEY` remain exclusively server-side (`process.env`); zero secrets exposed in browser source or `.env.example`. |
| Dependencies | `bun.lock`, `package.json` | `bun audit` verified 277 packages with 0 known vulnerabilities. |
| Client Rendering & DOM Sinks | `src/components/*` | React escapes all user/AI strings safely; `LanternVisuals.tsx` strips markdown asterisks without raw HTML injection; external Explorer links validate base58 signatures/addresses. |
| AI Privacy & Consent Boundary | `src/lantern-evidence.ts`, `server/coach-conversation.mjs` | `/api/coach` requires explicit `consent: true` and passes bounded, non-PII trade/behavior telemetry while excluding private plan rationales, mindset notes, and wallet addresses. |

## PoC Verification

### 1. CSV Formula Injection in Privacy & Trust Export

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unescaped Spreadsheet Formula Prefix |
| Impact | Medium |
| Affected File | `src/components/ConnectionsPrivacyPages.tsx:166` |
| Test Scenario | Imported execution containing `accountId: "=cmd|\"/C calc\"!A0"` exported via Privacy & Trust CSV button. |

#### How It Was Fixed
Replaced the custom quote-only helper with the canonical `csvCell` sanitizer from `src/behavioral-ledger.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `Export Journal CSV` iterates executions through `csvCell(e[k])` | Input reaches `csvCell` |
| 2 | `/^[\s\uFEFF]*[=+\-@]/.test(text)` matches `=cmd...` | Prefixes leading `'` |
| 3 | Output serializes as `"'=cmd|\"\"/C calc\"\"!A0"` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Leading formula characters are neutralized identically across both Journal and Privacy & Trust exports.

### 2. Unbounded Solana RPC Parameters in `/api/rpc`

#### Summary
| Field | Value |
|---|---|
| Issue Type | Insufficient Proxy Parameter Validation |
| Impact | Medium |
| Affected File | `server.ts:96` |
| Test Scenario | `POST /api/rpc` with `{ method: "getSignaturesForAddress", params: ["11111111111111111111111111111111", { limit: 1000, commitment: "confirmed" }] }` or `getAccountInfo` on an arbitrary non-program address. |

#### How It Was Fixed
`isRpcAllowed` in `server.ts` now delegates directly to `rpcAllowed` from `server/api.mjs`, validating decoded 32-byte addresses/64-byte signatures, exact allowed parameter keys, `limit` range `1..15`, and `[PROGRAM, MINT]` program scope.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `app.post('/api/rpc')` at `server.ts` | Calls `isRpcAllowed(method, params)` |
| 2 | `rpcAllowed` checks `keys === 'commitment,limit' && opt.limit <= 15` and `[PROGRAM, MINT].includes(p[0])` | Returns `false` |
| 3 | Handler immediately returns HTTP 400 `RPC method or parameters not allowed` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Disallowed RPC targets and oversized parameter queries fail closed before any upstream request is sent.

### 3. Outbound Supabase Origin Check & Security Headers

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Auth Provider URL & Missing Response Headers |
| Impact | Medium |
| Affected File | `server.ts:74` |
| Test Scenario | Server receives an authenticated `/api/coach` call while checking response headers and outbound auth target host/redirects. |

#### How It Was Fixed
Added `validatedSupabaseOrigin()` restricting auth and mindset RPC fetches to strict `https://*.supabase.co` origins with `redirect: 'error'`, plus global `X-Content-Type-Options: nosniff` and `/api/*` `Cache-Control: no-store`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `server.ts` Express middleware | Sets `X-Content-Type-Options: nosniff` & `Cache-Control: no-store` |
| 2 | `verifyOptionalSupabaseUser` calls `validatedSupabaseOrigin(...)` | Blocks non-HTTPS or non-`.supabase.co` origins |
| 3 | `fetch(..., { redirect: 'error' })` executes against verified HTTPS origin | **Handled Safely** |

#### Conclusion
**Fix Verified** - Bearer tokens can only be sent over HTTPS to verified `.supabase.co` origins without redirects, and sensitive API responses are not cached or MIME-sniffed.
