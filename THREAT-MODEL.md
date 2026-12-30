# HushBill Threat Model

HushBill is private invoicing for BNB Smart Chain, settled through NEAR Confidential Intents. This document states plainly what stays private, what is public, and what an auditor can verify. It does not claim anonymity that the underlying chains do not provide.

## Parties

- **Issuer / treasury**: creates the invoice and wants its treasury wallet, balance and payroll graph kept private.
- **Payer**: pays the invoice by depositing on BSC to a NEAR Intents deposit address.
- **Recipient**: receives the settled asset on BSC.
- **Auditor**: an accountant, client or sponsor who needs proof that a specific invoice was settled, without seeing the treasury.
- **Observer**: anyone reading public BSC blocks, mempool data or block explorers.

## What stays private

| Item | Where it lives | Why it stays private |
| --- | --- | --- |
| Sender treasury balance and holdings | Issuer's own wallets / NEAR Intents balance | Never written to an invoice, receipt or BSC transaction by HushBill. |
| Internal payer-to-recipient link | NEAR private shard (`intents.far`) | The confidential swap executes inside the private shard, so BSC does not record a direct transfer from the payer to the recipient. |
| Invoice memo and metadata | Off-chain, inside the HMAC-signed `hb_` invoice token | The memo, issuer name and description are encoded in the signed link shared with the payer. They are not posted onchain. The signature stops tampering; it does not encrypt the link, so anyone holding the link can read it. |
| Policy guard rules | Server-side policy evaluation | Per-invoice caps, rolling 24h caps, asset allowlists, timelocks and the emergency `agent_freeze` are checked before payout and are not published onchain. |
| API keys | Server-side environment on Vercel | NEAR Intents credentials are only used in Next.js route handlers and are never shipped to the browser or committed. |

## What is public on BSC mainnet

| Item | Visible details |
| --- | --- |
| Origin deposit transaction | The payer's sending address, the one-time deposit address, the token and the amount. |
| Destination payout transaction | The NEAR settlement address that sent the payout, the recipient, the token and the amount. |
| Timing | Block numbers and timestamps of both transactions. |

Live example, invoice **HB-2026-LIVE-01**:

- Deposit: 2.0 USDT to `0x47D2b630CFfa801065b2C00904b1421d583Cad10`, [BscScan](https://bscscan.com/tx/0xaf875542a90a6a2aa08c66565b307e6e39986122b7442916b8ae9f2a154c4588)
- Payout: 1.987389 USDC from settlement address `0x073c8a225c8cf9d3f9157f5c1a1dbe02407f5720` to `0xA17dFC103cE1Bd81812018cAC7Ca793aEAE3b63F`, [BscScan](https://bscscan.com/tx/0x11c1ba7b8d299abc720bd1cca4652d6e97f344239470f281b33e1825a9248436)
- 1Click correlation ID: `02b5b72b-1090-45ef-b1ec-f65843cb97bf`

In this test the same wallet both paid and received, so the payer and recipient are the same address by design of the test. The privacy property shown is that the payout came from a settlement address that is neither the depositor nor the deposit address.

## Honest limits (NEAR Intents ToS §7.1)

In foreign-to-foreign mode the swap settles privately on the NEAR private shard, but the BSC origin deposit and destination payout remain public chain transactions. An observer can try to correlate them by:

- **Timing**: a payout that lands shortly after a deposit.
- **Amount**: a payout amount close to the deposit minus fees, especially for unusual amounts.
- **Address reuse**: a payer or recipient that repeatedly uses the same public address.

Mitigations:

- One-time deposit addresses per invoice, so deposits are not grouped under one address.
- Payouts sent from shared NEAR settlement addresses used by many unrelated swaps.
- Batching or delaying payouts, and avoiding uniquely identifying amounts where possible.
- For full treasury and payroll unlinkability, settle directly from an embedded Confidential Intents balance through the NEAR Agent API, so no public BSC deposit from the treasury is needed.

HushBill shows this disclosure on the pay page and on the verification page.

## What an auditor verifies without seeing the treasury

On [`/verify`](https://hushbill.vercel.app/verify):

1. **Live BSC mainnet settlement** (`POST /api/verify-mainnet`):
   - Both transaction hashes exist on BSC mainnet and succeeded (`status == 0x1`).
   - The deposit transaction contains a BSC USDT or USDC `Transfer` to the expected deposit address.
   - The payout transaction contains a BSC USDT or USDC `Transfer` to the expected recipient.
   - The payout sender differs from the depositor and from the deposit address (`privacyBreakVerified: true`).
   - The payout was mined at or after the deposit.
   - The live witnessed NEAR transparency log checkpoint (origin, tree size, root hash, witnessed flag) at verification time.
2. **Agent API receipt JSON**: checks the selective-disclosure receipt and its commitment against the transparency log. Built-in samples are labeled "Sample Receipt (Demo Mode)".

The auditor learns the invoice amount, asset, recipient, transaction hashes and block numbers. The auditor does not learn the sender's treasury balance, agent ID or other payments.

Auditors can export the result as a JSON receipt or print / save it as a PDF.

## Out of scope

- Compromise of the issuer's device, wallet or the signed link itself.
- Traffic analysis by network observers or RPC providers.
- Bugs or policy changes in NEAR Intents, bridges or BSC itself.
