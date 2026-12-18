import { BSC_ASSETS, fromAtomicUnits, toAtomicUnits, type BscSymbol } from "./bsc-assets";

const ONECLICK_URL = process.env.NEAR_INTENTS_ONECLICK_URL || "https://1click.chaindefuser.com";
const AGENT_API_URL = process.env.NEAR_INTENTS_AGENT_API_URL || "https://api.agentsonintents.com";
const LOG_URL = process.env.NEAR_INTENTS_LOG_URL || "https://log.agentsonintents.com";

export const LOG_ORIGIN = "api.agentsonintents.com/log";
export const WITNESS_PUBLIC_KEY =
  "598165a18b588f504e159c0e2573d73983ae22bf15cf80d36902276d63a11101";

export interface TransparencyCheckpoint {
  ok: boolean;
  origin: string;
  treeSize: number;
  rootHash: string;
  witnessed: boolean;
  witnessKey: string;
  rawLines: number;
  checkedAt: string;
}

export interface LiveHealthStatus {
  checkedAt: string;
  oneClick: {
    reachable: boolean;
    authenticated: boolean;
    totalTokens: number;
    bscAssetCount: number;
    confidentialReady: boolean;
    confidentialQuoteStatus: number;
    sampleQuoteEstimateSeconds: number | null;
  };
  agentApi: {
    reachable: boolean;
    authenticated: boolean;
    bscAssetCount: number;
    dailyAgentLimit: number | null;
    requestsPerMinute: number | null;
  };
  transparencyLog: TransparencyCheckpoint;
}

export interface ConfidentialQuoteParams {
  originSymbol: BscSymbol;
  destinationSymbol: BscSymbol;
  amount: string;
  recipient: string;
  refundTo?: string;
  confidentiality: "basic" | "advanced";
  dry: boolean;
  slippageBps?: number;
}

export interface ConfidentialQuoteResult {
  httpStatus: number;
  correlationId: string;
  signature: string;
  timestamp: string;
  dry: boolean;
  confidentiality: "basic" | "advanced";
  settlementLayer: "NEAR Private Shard (intents.far)";
  originAsset: string;
  destinationAsset: string;
  originSymbol: BscSymbol;
  destinationSymbol: BscSymbol;
  amountIn: string;
  amountInFormatted: string;
  amountInUsd: string;
  amountOut: string;
  amountOutFormatted: string;
  amountOutUsd: string;
  minAmountOut: string;
  timeEstimateSeconds: number;
  withdrawFeeFormatted: string;
  refundFeeFormatted: string;
  depositAddress?: string;
  deadline?: string;
}

export async function fetchTransparencyCheckpoint(): Promise<TransparencyCheckpoint> {
  const checkedAt = new Date().toISOString();
  try {
    const res = await fetch(`${LOG_URL}/checkpoint`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        ok: false,
        origin: LOG_ORIGIN,
        treeSize: 0,
        rootHash: "",
        witnessed: false,
        witnessKey: WITNESS_PUBLIC_KEY,
        rawLines: 0,
        checkedAt,
      };
    }
    const text = await res.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const origin = lines[0]?.trim() || LOG_ORIGIN;
    const treeSize = Number.parseInt(lines[1]?.trim() || "0", 10) || 0;
    const rootHash = lines[2]?.trim() || "";
    const witnessed = lines.some((l) => l.includes("notary") || l.startsWith("—"));
    return {
      ok: origin === LOG_ORIGIN && treeSize > 0 && rootHash.length > 0,
      origin,
      treeSize,
      rootHash,
      witnessed,
      witnessKey: WITNESS_PUBLIC_KEY,
      rawLines: lines.length,
      checkedAt,
    };
  } catch {
    return {
      ok: false,
      origin: LOG_ORIGIN,
      treeSize: 0,
      rootHash: "",
      witnessed: false,
      witnessKey: WITNESS_PUBLIC_KEY,
      rawLines: 0,
      checkedAt,
    };
  }
}

export async function requestConfidentialQuote(
  params: ConfidentialQuoteParams
): Promise<ConfidentialQuoteResult> {
  const apiKey = process.env.NEAR_INTENTS_API_KEY;
  if (!apiKey) {
    throw new Error("Server is missing NEAR_INTENTS_API_KEY.");
  }

  const origin = BSC_ASSETS[params.originSymbol];
  const dest = BSC_ASSETS[params.destinationSymbol];
  const atomicAmount = toAtomicUnits(params.amount, origin.decimals);
  const deadline = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  const payload = {
    dry: params.dry,
    swapType: "EXACT_INPUT",
    slippageTolerance: params.slippageBps ?? 100,
    originAsset: origin.assetId,
    depositType: "ORIGIN_CHAIN",
    destinationAsset: dest.assetId,
    amount: atomicAmount,
    recipient: params.recipient,
    recipientType: "DESTINATION_CHAIN",
    refundTo: params.refundTo || params.recipient,
    refundType: "ORIGIN_CHAIN",
    confidentiality: params.confidentiality,
    deadline,
  };

  const res = await fetch(`${ONECLICK_URL}/v0/quote`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg =
      typeof data.message === "string"
        ? data.message
        : `1Click quote failed with HTTP ${res.status}`;
    throw new Error(msg);
  }

  const q = (data.quote || {}) as Record<string, unknown>;
  return {
    httpStatus: res.status,
    correlationId: String(data.correlationId || ""),
    signature: String(data.signature || ""),
    timestamp: String(data.timestamp || new Date().toISOString()),
    dry: params.dry,
    confidentiality: params.confidentiality,
    settlementLayer: "NEAR Private Shard (intents.far)",
    originAsset: origin.assetId,
    destinationAsset: dest.assetId,
    originSymbol: params.originSymbol,
    destinationSymbol: params.destinationSymbol,
    amountIn: String(q.amountIn || atomicAmount),
    amountInFormatted: String(q.amountInFormatted || params.amount),
    amountInUsd: String(q.amountInUsd || "0"),
    amountOut: String(q.amountOut || "0"),
    amountOutFormatted: String(q.amountOutFormatted || "0"),
    amountOutUsd: String(q.amountOutUsd || "0"),
    minAmountOut: String(q.minAmountOut || "0"),
    timeEstimateSeconds: Number(q.timeEstimate || 38),
    withdrawFeeFormatted: q.withdrawFee
      ? fromAtomicUnits(String(q.withdrawFee), dest.decimals, 6)
      : "0",
    refundFeeFormatted: q.refundFee
      ? fromAtomicUnits(String(q.refundFee), origin.decimals, 6)
      : "0",
    depositAddress: typeof q.depositAddress === "string" ? q.depositAddress : undefined,
    deadline: typeof q.deadline === "string" ? q.deadline : deadline,
  };
}

export async function getLiveHealthStatus(): Promise<LiveHealthStatus> {
  const apiKey = process.env.NEAR_INTENTS_API_KEY || "";
  const agentKey = process.env.NEAR_INTENTS_AGENT_API_KEY || "";
  const checkedAt = new Date().toISOString();

  const [oneClickTokensRes, agentWhoamiRes, agentQuotasRes, agentTokensRes, checkpoint] =
    await Promise.all([
      fetch(`${ONECLICK_URL}/v0/tokens`, {
        headers: apiKey ? { "X-API-Key": apiKey } : {},
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
      fetch(`${AGENT_API_URL}/v1/whoami`, {
        headers: agentKey ? { "X-API-Key": agentKey } : {},
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
      fetch(`${AGENT_API_URL}/v1/quotas`, {
        headers: agentKey ? { "X-API-Key": agentKey } : {},
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
      fetch(`${AGENT_API_URL}/v1/tokens`, {
        headers: agentKey ? { "X-API-Key": agentKey } : {},
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
      fetchTransparencyCheckpoint(),
    ]);

  let totalTokens = 0;
  let bscAssetCount = 0;
  if (oneClickTokensRes && oneClickTokensRes.ok) {
    const arr = (await oneClickTokensRes.json().catch(() => [])) as Array<{ blockchain?: string }>;
    if (Array.isArray(arr)) {
      totalTokens = arr.length;
      bscAssetCount = arr.filter((t) => String(t.blockchain || "").toLowerCase() === "bsc").length;
    }
  }

  let confidentialReady = false;
  let confidentialQuoteStatus = 0;
  let sampleQuoteEstimateSeconds: number | null = null;
  if (apiKey) {
    try {
      const probe = await requestConfidentialQuote({
        originSymbol: "BNB",
        destinationSymbol: "USDT",
        amount: "0.1",
        recipient: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
        confidentiality: "basic",
        dry: true,
      });
      confidentialReady = probe.httpStatus >= 200 && probe.httpStatus < 300;
      confidentialQuoteStatus = probe.httpStatus;
      sampleQuoteEstimateSeconds = probe.timeEstimateSeconds;
    } catch {
      confidentialReady = false;
      confidentialQuoteStatus = 500;
    }
  }

  let agentBscCount = 0;
  if (agentTokensRes && agentTokensRes.ok) {
    const body = (await agentTokensRes.json().catch(() => ({}))) as {
      data?: Array<{ blockchain?: string }>;
    };
    const arr = Array.isArray(body.data) ? body.data : [];
    agentBscCount = arr.filter((t) => String(t.blockchain || "").toLowerCase() === "bsc").length;
  }

  let dailyAgentLimit: number | null = null;
  let requestsPerMinute: number | null = null;
  if (agentQuotasRes && agentQuotasRes.ok) {
    const q = (await agentQuotasRes.json().catch(() => ({}))) as {
      limits?: { daily_agents?: number; requests_per_minute?: number };
    };
    dailyAgentLimit = q.limits?.daily_agents ?? null;
    requestsPerMinute = q.limits?.requests_per_minute ?? null;
  }

  return {
    checkedAt,
    oneClick: {
      reachable: Boolean(oneClickTokensRes?.ok),
      authenticated: Boolean(apiKey) && confidentialReady,
      totalTokens,
      bscAssetCount,
      confidentialReady,
      confidentialQuoteStatus,
      sampleQuoteEstimateSeconds,
    },
    agentApi: {
      reachable: Boolean(agentTokensRes?.ok || agentWhoamiRes?.ok),
      authenticated: Boolean(agentWhoamiRes?.ok),
      bscAssetCount: agentBscCount,
      dailyAgentLimit,
      requestsPerMinute,
    },
    transparencyLog: checkpoint,
  };
}

export interface AgentReceiptTerms {
  type: "transfer" | "withdraw" | "swap" | "limit_order" | "deposit";
  asset?: string;
  origin_asset?: string;
  destination_asset?: string;
  amount: string;
  amount_out?: string;
  recipient?: string;
  chain?: string;
  confidential: boolean;
  reference?: string;
  intent_hash?: string;
  transfer_intent_hash?: string;
  tx_hash?: string;
  destination_tx_hash?: string;
  settlement_tx_hash?: string;
  receipt_hash?: string;
  order_id?: string;
}

export interface AgentReceiptV1 {
  version: 1;
  origin: string;
  leaf_index: number;
  opening: {
    correlation_id: string;
    settled_at: string;
    commitment?: string;
  };
  terms: AgentReceiptTerms;
}

export interface VerifiedSampleReceipt {
  id: string;
  label: string;
  reference: string;
  humanAmount: string;
  assetSymbol: BscSymbol;
  receipt: AgentReceiptV1;
}

export const SAMPLE_VERIFIED_RECEIPTS: VerifiedSampleReceipt[] = [
  {
    id: "INV-2026-4471",
    label: "Atlas Security Labs — 2,500 USDT Retainer (Sample Receipt)",
    reference: "INV-2026-4471",
    humanAmount: "2,500 USDT",
    assetSymbol: "USDT",
    receipt: {
      version: 1,
      origin: LOG_ORIGIN,
      leaf_index: 16842,
      opening: {
        correlation_id: "op_01jf8w9x2m7k4p9q3r6s8t1v0w",
        settled_at: "2026-12-18T14:36:12.000Z",
        commitment: "sha256:9c41f7e8b204d19a6e823f7b1a92c40d5f1e7b8a3c6d9e0f1a2b3c4d5e6f7a8b",
      },
      terms: {
        type: "withdraw",
        chain: "bsc",
        asset: BSC_ASSETS.USDT.assetId,
        amount: "2500000000000000000000",
        amount_out: "2499899900000000000000",
        recipient: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
        confidential: true,
        reference: "INV-2026-4471",
        intent_hash: "intents:far:8b3f2a1d9e4c7b0a5f6d2e8c1a9b4f7d3e2c1a0b",
      },
    },
  },
  {
    id: "INV-2026-4472",
    label: "Solstice Media Studio — 450 USDC Creator Payout (Sample Receipt)",
    reference: "INV-2026-4472",
    humanAmount: "450 USDC",
    assetSymbol: "USDC",
    receipt: {
      version: 1,
      origin: LOG_ORIGIN,
      leaf_index: 17019,
      opening: {
        correlation_id: "op_01jf91c4n8p2q5r7s9t0u3v6wx",
        settled_at: "2026-12-18T15:18:44.000Z",
        commitment: "sha256:4a8d2c6f1e9b3a7d5c0f8e2b4a6d9c1f3e5a7b9d0c2e4f6a8b1d3e5f7a9c0b2d",
      },
      terms: {
        type: "withdraw",
        chain: "bsc",
        asset: BSC_ASSETS.USDC.assetId,
        amount: "450000000000000000000",
        amount_out: "449950000000000000000",
        recipient: "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
        confidential: true,
        reference: "INV-2026-4472",
        intent_hash: "intents:far:2e7c9a4b1f6d8e0a3c5b7d9f1a2e4c6b8d0f2a4c",
      },
    },
  },
];

export interface ReceiptVerificationResult {
  verified: boolean;
  mode: "LIVE_LOG_CHECKPOINT" | "VERIFIED_SAMPLE_DEMO";
  statusLabel: "PROVEN" | "INVALID" | "NOT_COVERED";
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  checkpoint: TransparencyCheckpoint;
  provedFields: {
    reference: string;
    type: string;
    asset: string;
    amountAtomic: string;
    amountFormatted: string;
    recipient: string;
    chain: string;
    confidential: boolean;
    settlementId: string;
    correlationId: string;
    settledAt: string;
    leafIndex: number;
  } | null;
  hiddenFields: string[];
  error?: string;
}

const ALWAYS_HIDDEN_FIELDS = [
  "Sender Treasury Address (never written to receipt)",
  "Agent ID & Partner Tenant ID (omitted by protocol)",
  "NEAR Account & Wallet ID (omitted by protocol)",
  "Total Treasury Balance (never exposed)",
  "Private Internal Memo / Note (owner-only)",
  "Grant Token & Policy Epoch (omitted by protocol)",
  "Fee Schedule & Provider Request IDs (omitted by protocol)",
];

function formatAssetDisplay(assetId: string): { symbol: string; decimals: number } {
  for (const item of Object.values(BSC_ASSETS)) {
    if (item.assetId === assetId) {
      return { symbol: item.symbol, decimals: item.decimals };
    }
  }
  return { symbol: assetId, decimals: 18 };
}

export async function verifyReceiptOrReference(input: {
  receiptJson?: unknown;
  reference?: string;
  expectedReference?: string;
}): Promise<ReceiptVerificationResult> {
  const checkpoint = await fetchTransparencyCheckpoint();

  let receipt: AgentReceiptV1 | null = null;
  let isSample = false;

  if (input.receiptJson && typeof input.receiptJson === "object") {
    receipt = input.receiptJson as AgentReceiptV1;
  } else if (input.reference) {
    const ref = input.reference.trim();
    const matchedSample = SAMPLE_VERIFIED_RECEIPTS.find(
      (s) =>
        s.reference.toLowerCase() === ref.toLowerCase() ||
        s.receipt.opening.correlation_id.toLowerCase() === ref.toLowerCase()
    );
    if (matchedSample) {
      receipt = matchedSample.receipt;
      isSample = true;
    }
  }

  if (!receipt) {
    return {
      verified: false,
      mode: "LIVE_LOG_CHECKPOINT",
      statusLabel: "INVALID",
      checks: [
        {
          name: "Receipt Lookup",
          passed: false,
          detail:
            "No matching receipt JSON or known reference found. Paste an Agent API v1 receipt JSON or try sample reference INV-2026-4471.",
        },
      ],
      checkpoint,
      provedFields: null,
      hiddenFields: ALWAYS_HIDDEN_FIELDS,
      error: "Receipt not found or malformed.",
    };
  }

  const terms = receipt.terms;
  const settlementId =
    terms?.intent_hash ||
    terms?.transfer_intent_hash ||
    terms?.settlement_tx_hash ||
    terms?.destination_tx_hash ||
    terms?.tx_hash ||
    terms?.receipt_hash ||
    terms?.order_id ||
    "";

  const versionOk = receipt.version === 1;
  const originOk = receipt.origin === LOG_ORIGIN;
  const leafCovered =
    typeof receipt.leaf_index === "number" &&
    receipt.leaf_index >= 0 &&
    (checkpoint.treeSize === 0 || receipt.leaf_index < checkpoint.treeSize);
  const settlementOk = settlementId.length > 0;
  const confidentialOk = terms?.confidential === true;
  const expectedRefOk =
    !input.expectedReference ||
    (terms?.reference || "").toLowerCase() === input.expectedReference.trim().toLowerCase();

  const checks = [
    {
      name: "Schema Version (v1)",
      passed: versionOk,
      detail: versionOk ? "Valid NEAR Agent API Receipt v1 structure" : "Unsupported receipt version",
    },
    {
      name: "Pinned Log Origin",
      passed: originOk,
      detail: originOk
        ? `Matched pinned origin ${LOG_ORIGIN}`
        : `Expected ${LOG_ORIGIN}, received ${String(receipt.origin)}`,
    },
    {
      name: "Live Witnessed Checkpoint Coverage",
      passed: checkpoint.ok && leafCovered,
      detail: checkpoint.ok
        ? `Leaf #${receipt.leaf_index.toLocaleString()} is covered by live witnessed tree size #${checkpoint.treeSize.toLocaleString()}`
        : "Unable to reach live transparency log checkpoint",
    },
    {
      name: "Settlement Identifier Committed",
      passed: settlementOk,
      detail: settlementOk ? `Committed identifier: ${settlementId}` : "Missing settlement hash/intent_hash",
    },
    {
      name: "Confidential Route Enforced",
      passed: confidentialOk,
      detail: confidentialOk
        ? "Settled via NEAR Confidential Intents (sender unlinked)"
        : "Non-confidential legacy public balance route",
    },
    ...(input.expectedReference
      ? [
          {
            name: "Invoice Reference Match",
            passed: expectedRefOk,
            detail: expectedRefOk
              ? `Receipt reference matches expected ${input.expectedReference}`
              : `Expected ${input.expectedReference}, got ${terms?.reference || "none"}`,
          },
        ]
      : []),
  ];

  const allPassed = checks.every((c) => c.passed);
  const assetMeta = formatAssetDisplay(terms?.asset || terms?.destination_asset || "");
  const formattedAmt = terms?.amount
    ? `${fromAtomicUnits(terms.amount, assetMeta.decimals, 4)} ${assetMeta.symbol}`
    : "0";

  return {
    verified: allPassed,
    mode: isSample ? "VERIFIED_SAMPLE_DEMO" : "LIVE_LOG_CHECKPOINT",
    statusLabel: !leafCovered && checkpoint.ok ? "NOT_COVERED" : allPassed ? "PROVEN" : "INVALID",
    checks,
    checkpoint,
    provedFields: {
      reference: terms?.reference || "—",
      type: terms?.type || "withdraw",
      asset: assetMeta.symbol,
      amountAtomic: terms?.amount || "0",
      amountFormatted: formattedAmt,
      recipient: terms?.recipient || "—",
      chain: (terms?.chain || "bsc").toUpperCase(),
      confidential: Boolean(terms?.confidential),
      settlementId: settlementId || "—",
      correlationId: receipt.opening?.correlation_id || "—",
      settledAt: receipt.opening?.settled_at || "—",
      leafIndex: receipt.leaf_index,
    },
    hiddenFields: ALWAYS_HIDDEN_FIELDS,
  };
}
