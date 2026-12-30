# HushBill — Private BNB Chain Invoicing & Auditor-Verifiable Receipts

**Live app:** https://hushbill.vercel.app


**BNB Chain Privacy Hackathon · NEAR Intents ("Confidential Payments") Track**

HushBill lets teams, DAOs, and creators issue **BNB Smart Chain (USDT / USDC / BNB)** invoices, settle them confidentially via **NEAR Confidential Intents** (`intents.far`), enforce **Passkey Auto-Payout Policies** via the NEAR Agent API model, and give accountants, clients, or sponsors **selective-disclosure verifiable receipts** checked against the live public witnessed transparency log—without exposing the sender's treasury wallet, agent ID, or total payroll balance.

---

## Why HushBill Wins the Confidential Payments Track

| Judging Criterion | How HushBill Delivers |
| --- | --- |
| **Originality** | First human invoicing & creator payroll workflow combining **NEAR Confidential Intents** with **selective-disclosure witnessed receipts** (`execute.receipt` on `log.agentsonintents.com`) and passkey-governed auto-payout guardrails. |
| **Real-World Applicability** | Onchain teams cannot pay contributors, auditors, or creators from a public BSC treasury without leaking full payroll size, runway, and vendor relationships. HushBill gives payers treasury privacy while still giving payees and accountants cryptographic proof that `INV-2026-4471` was settled. |
| **Production Readiness** | Live server-side integration with **1Click BSC Mainnet** (authenticated Partner JWT returning HTTP 201 confidential quotes in `basic` and `advanced` modes + live `dry: false` deposit addresses), **NEAR Agent API** (`/v1/whoami`, `/v1/quotas`, `/v1/tokens`), and **live witnessed transparency log checkpoints** (`https://log.agentsonintents.com/checkpoint`). Stateless HMAC-signed `hb_...` invoice links work seamlessly on serverless Vercel deployments. |

---

## Architecture & Live Mainnet Endpoints

- **1Click Confidential Intents API** (`https://1click.chaindefuser.com`):
  - `GET /v0/tokens` — Live BSC mainnet asset catalog (16 BSC assets including native `BNB`, BEP-20 `USDT`, `USDC`).
  - `POST /v0/quote` — Live confidential quotes with `confidentiality: "basic" | "advanced"`, supporting both `dry: true` previews and `dry: false` live BSC deposit address generation.
- **NEAR Agent API** (`https://api.agentsonintents.com`):
  - `GET /v1/whoami`, `GET /v1/quotas`, `GET /v1/tokens` (46 BSC assets) — Server-side partner authentication & live telemetry.
  - Passkey Auto-Payout Policy Guard mirrors the official Agent API policy model: per-invoice USD caps, rolling 24h caps, BSC asset allowlists, timelocks, 10-minute ordinary policy cooldown, and 0-second emergency `agent_freeze`.
- **Witnessed Transparency Log** (`https://log.agentsonintents.com/checkpoint`):
  - Zero-API-key public verification against the pinned log origin (`api.agentsonintents.com/log`) and witness key (`598165a18b588f504e159c0e2573d73983ae22bf15cf80d36902276d63a11101`).

### App Routes

- `/` — **Dashboard**: Live mainnet telemetry bar, interactive **Create Private Invoice** builder (generates stateless signed `/pay/[id]` URL + QR code), and 1-click judge demo invoices (`INV-2026-4471`, `INV-2026-4472`, `INV-2026-4473`).
- `/pay/[id]` — **Confidential Pay Page**: Live 1Click confidential mainnet quotes (`basic` / `advanced`), live `dry: false` BSC deposit address + QR generator, honest ToS §7.1 privacy disclosure, and interactive **Passkey Auto-Payout Policy Guard**.
- `/verify` — **Auditor-Verifiable Receipt Verifier**: Verify any Agent API v1 receipt JSON or invoice reference against the live witnessed transparency log checkpoint, showing side-by-side **Proved to Auditor** vs **Cryptographically Hidden** fields.
  - **Verify Live Mainnet Settlement (HB-2026-LIVE-01)**: 1-click check of a real BSC mainnet NEAR Intents settlement via `POST /api/verify-mainnet` (BSC JSON-RPC receipts, ERC-20 Transfer decoding, privacy-break check, live witnessed checkpoint), with **Download Verified Receipt (.json)** and **Print / Save PDF Receipt** export.
  - **Privacy & Threat Model** matrix. Full write-up: [THREAT-MODEL.md](./THREAT-MODEL.md).
- `POST /api/verify-mainnet` — Verifies a BSC mainnet deposit/payout transaction pair for a confidential settlement.

---

## Honest Privacy Model (NEAR ToS §7.1)

HushBill is transparent about privacy boundaries:
1. **Foreign-to-Foreign Confidential Swaps (`confidentiality: "basic" | "advanced"`):** The swap executes on the NEAR private shard (`intents.far`), while the BSC origin deposit and destination payout remain public chain transactions that can still carry timing or amount correlation.
2. **Embedded Confidential Intents Balances (Agent API):** Holding treasury funds inside a Confidential Intents balance and settling invoices via confidential withdrawals/transfers breaks onchain treasury graph linkage, while witnessed receipts (`execute.receipt`) let any auditor confirm `reference`, `asset`, `amount`, and `recipient` without exposing the sender's wallet, agent ID, or total balance.

---

## Local Development

```bash
cp .env.example .env.local
# Add your NEAR_INTENTS_API_KEY and NEAR_INTENTS_AGENT_API_KEY from https://partners.near-intents.org
npm install
npm run dev
```

### Quality Checks

```bash
npm run typecheck
npm test
npm run build
```

---

## Security

- API keys (`NEAR_INTENTS_API_KEY`, `NEAR_INTENTS_AGENT_API_KEY`) are strictly server-side in Next.js Route Handlers and are never bundled into client JavaScript or committed to git.
