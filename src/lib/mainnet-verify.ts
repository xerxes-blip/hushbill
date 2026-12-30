import { fetchTransparencyCheckpoint, type TransparencyCheckpoint } from "./near-intents";

export const BSC_RPC_URLS = [
  "https://bsc-rpc.publicnode.com",
  "https://bsc-dataseed.binance.org/",
] as const;

export const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export const BSC_TOKENS: Record<string, { symbol: string; decimals: number }> = {
  "0x55d398326f99059ff775485246999027b3197955": { symbol: "USDT", decimals: 18 },
  "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d": { symbol: "USDC", decimals: 18 },
};

export const LIVE_MAINNET_SETTLEMENT = {
  invoiceId: "HB-2026-LIVE-01",
  correlationId: "02b5b72b-1090-45ef-b1ec-f65843cb97bf",
  expectedDepositAddress: "0x47D2b630CFfa801065b2C00904b1421d583Cad10",
  expectedRecipient: "0xA17dFC103cE1Bd81812018cAC7Ca793aEAE3b63F",
  depositTxHash: "0xaf875542a90a6a2aa08c66565b307e6e39986122b7442916b8ae9f2a154c4588",
  payoutTxHash: "0x11c1ba7b8d299abc720bd1cca4652d6e97f344239470f281b33e1825a9248436",
} as const;

export interface MainnetVerifyInput {
  invoiceId?: string;
  depositTxHash: string;
  payoutTxHash: string;
  expectedDepositAddress: string;
  expectedRecipient: string;
  correlationId?: string;
}

export interface RpcLog {
  address: string;
  topics: string[];
  data: string;
}

export interface RpcReceipt {
  status?: string;
  blockNumber?: string;
  from?: string;
  to?: string;
  transactionHash?: string;
  logs?: RpcLog[];
}

export interface TokenTransfer {
  token: string;
  symbol: string;
  decimals: number;
  from: string;
  to: string;
  amountAtomic: string;
  amount: string;
}

export interface LegSummary {
  txHash: string;
  bscScanUrl: string;
  found: boolean;
  succeeded: boolean;
  status: string | null;
  blockNumber: number | null;
  txFrom: string | null;
  txTo: string | null;
  transfers: TokenTransfer[];
  matchedTransfer: TokenTransfer | null;
}

export interface VerifyCheck {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

export interface MainnetVerificationResult {
  valid: boolean;
  privacyBreakVerified: boolean;
  invoiceId: string | null;
  correlationId: string | null;
  network: "BNB Smart Chain Mainnet";
  chainId: 56;
  rpcUsed: string | null;
  deposit: LegSummary | null;
  payout: LegSummary | null;
  privacyBreak: {
    depositFrom: string | null;
    depositAddress: string;
    payoutFrom: string | null;
    payoutTo: string | null;
    payoutFromDiffersFromDepositFrom: boolean;
    payoutFromDiffersFromDepositAddress: boolean;
  };
  checks: VerifyCheck[];
  reasons: string[];
  transparencyCheckpoint: TransparencyCheckpoint | null;
  verifiedAt: string;
}

export class MainnetInputError extends Error {}

const TX_RE = /^0x[a-fA-F0-9]{64}$/;
const ADDR_RE = /^0x[a-fA-F0-9]{40}$/;

export function isTxHash(v: unknown): v is string {
  return typeof v === "string" && TX_RE.test(v.trim());
}

export function isEvmAddress(v: unknown): v is string {
  return typeof v === "string" && ADDR_RE.test(v.trim());
}

function topicToAddress(topic: string): string {
  return "0x" + topic.slice(-40).toLowerCase();
}

export function formatUnits(atomic: bigint, decimals: number, maxFrac = 6): string {
  const neg = atomic < 0n;
  const v = neg ? -atomic : atomic;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  let frac = (v % base).toString().padStart(decimals, "0").slice(0, maxFrac).replace(/0+$/, "");
  if (frac.length === 0) frac = "0";
  return (neg ? "-" : "") + whole.toString() + "." + frac;
}

export function decodeTransferLogs(logs: RpcLog[] | undefined): TokenTransfer[] {
  const out: TokenTransfer[] = [];
  for (const log of logs ?? []) {
    if (!log || !Array.isArray(log.topics) || log.topics.length < 3) continue;
    if ((log.topics[0] || "").toLowerCase() !== TRANSFER_TOPIC) continue;
    const token = (log.address || "").toLowerCase();
    const known = BSC_TOKENS[token];
    let amountAtomic = 0n;
    try {
      amountAtomic = BigInt(log.data && log.data !== "0x" ? log.data : "0x0");
    } catch {
      continue;
    }
    const decimals = known?.decimals ?? 18;
    out.push({
      token,
      symbol: known?.symbol ?? "UNKNOWN",
      decimals,
      from: topicToAddress(log.topics[1]),
      to: topicToAddress(log.topics[2]),
      amountAtomic: amountAtomic.toString(),
      amount: formatUnits(amountAtomic, decimals),
    });
  }
  return out;
}

export function parseMainnetInput(body: unknown): MainnetVerifyInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new MainnetInputError("Request body must be a JSON object.");
  }
  const b = body as Record<string, unknown>;
  const errors: string[] = [];
  if (!isTxHash(b.depositTxHash)) errors.push("depositTxHash must be a 0x-prefixed 32-byte transaction hash.");
  if (!isTxHash(b.payoutTxHash)) errors.push("payoutTxHash must be a 0x-prefixed 32-byte transaction hash.");
  if (!isEvmAddress(b.expectedDepositAddress)) errors.push("expectedDepositAddress must be a 0x-prefixed 20-byte EVM address.");
  if (!isEvmAddress(b.expectedRecipient)) errors.push("expectedRecipient must be a 0x-prefixed 20-byte EVM address.");
  for (const k of ["invoiceId", "correlationId"] as const) {
    if (b[k] !== undefined && b[k] !== null && typeof b[k] !== "string") {
      errors.push(k + " must be a string.");
    }
  }
  if (errors.length) throw new MainnetInputError(errors.join(" "));
  const dep = (b.depositTxHash as string).trim().toLowerCase();
  const pay = (b.payoutTxHash as string).trim().toLowerCase();
  if (dep === pay) {
    throw new MainnetInputError("depositTxHash and payoutTxHash must be two different transactions.");
  }
  return {
    invoiceId: typeof b.invoiceId === "string" ? b.invoiceId.trim().slice(0, 120) : undefined,
    correlationId: typeof b.correlationId === "string" ? b.correlationId.trim().slice(0, 120) : undefined,
    depositTxHash: dep,
    payoutTxHash: pay,
    expectedDepositAddress: (b.expectedDepositAddress as string).trim(),
    expectedRecipient: (b.expectedRecipient as string).trim(),
  };
}

type FetchLike = typeof fetch;

async function rpcCall(fetchImpl: FetchLike, url: string, method: string, params: unknown[]): Promise<unknown> {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error("RPC HTTP " + res.status);
  const json = (await res.json()) as { result?: unknown; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message || "RPC error");
  return json.result;
}

export interface RpcDeps {
  fetchImpl?: FetchLike;
  rpcUrls?: readonly string[];
  checkpointFetcher?: () => Promise<TransparencyCheckpoint>;
}

async function fetchReceipts(
  hashes: string[],
  deps: RpcDeps
): Promise<{ receipts: (RpcReceipt | null)[]; rpcUsed: string }> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const urls = deps.rpcUrls ?? BSC_RPC_URLS;
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const chainId = await rpcCall(fetchImpl, url, "eth_chainId", []);
      if (typeof chainId === "string" && parseInt(chainId, 16) !== 56) {
        throw new Error("RPC is not BSC mainnet (chainId " + chainId + ")");
      }
      const receipts: (RpcReceipt | null)[] = [];
      for (const h of hashes) {
        const r = await rpcCall(fetchImpl, url, "eth_getTransactionReceipt", [h]);
        receipts.push((r as RpcReceipt | null) ?? null);
      }
      return { receipts, rpcUsed: url };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(
    "Could not reach a BSC mainnet RPC endpoint." + (lastErr instanceof Error ? " " + lastErr.message : "")
  );
}

function summarizeLeg(txHash: string, receipt: RpcReceipt | null): LegSummary {
  const found = !!receipt;
  const status = receipt?.status ?? null;
  return {
    txHash,
    bscScanUrl: "https://bscscan.com/tx/" + txHash,
    found,
    succeeded: status === "0x1",
    status,
    blockNumber: receipt?.blockNumber ? parseInt(receipt.blockNumber, 16) : null,
    txFrom: receipt?.from ? receipt.from.toLowerCase() : null,
    txTo: receipt?.to ? receipt.to.toLowerCase() : null,
    transfers: decodeTransferLogs(receipt?.logs),
    matchedTransfer: null,
  };
}

export async function verifyMainnetSettlement(
  input: MainnetVerifyInput,
  deps: RpcDeps = {}
): Promise<MainnetVerificationResult> {
  const verifiedAt = new Date().toISOString();
  const depositAddr = input.expectedDepositAddress.toLowerCase();
  const recipient = input.expectedRecipient.toLowerCase();
  const checks: VerifyCheck[] = [];
  const reasons: string[] = [];

  const checkpointPromise = (deps.checkpointFetcher ?? fetchTransparencyCheckpoint)().catch(() => null);

  const { receipts, rpcUsed } = await fetchReceipts([input.depositTxHash, input.payoutTxHash], deps);
  const deposit = summarizeLeg(input.depositTxHash, receipts[0]);
  const payout = summarizeLeg(input.payoutTxHash, receipts[1]);

  const add = (id: string, name: string, passed: boolean, detail: string, failReason?: string) => {
    checks.push({ id, name, passed, detail });
    if (!passed) reasons.push(failReason ?? detail);
  };

  add(
    "deposit_success",
    "Deposit transaction succeeded on BSC mainnet",
    deposit.succeeded,
    !deposit.found
      ? "Deposit transaction " + input.depositTxHash + " was not found on BSC mainnet."
      : deposit.succeeded
        ? "Deposit tx confirmed with status 0x1 in block " + deposit.blockNumber + "."
        : "Deposit transaction reverted (status " + deposit.status + ").",
  );
  add(
    "payout_success",
    "Payout transaction succeeded on BSC mainnet",
    payout.succeeded,
    !payout.found
      ? "Payout transaction " + input.payoutTxHash + " was not found on BSC mainnet."
      : payout.succeeded
        ? "Payout tx confirmed with status 0x1 in block " + payout.blockNumber + "."
        : "Payout transaction reverted (status " + payout.status + ").",
  );

  const known = (t: TokenTransfer) => t.symbol === "USDT" || t.symbol === "USDC";

  const depMatch =
    deposit.transfers.find((t) => known(t) && t.to === depositAddr) ?? null;
  deposit.matchedTransfer = depMatch;
  add(
    "deposit_to_deposit_address",
    "Deposit transferred BSC USDT/USDC to the expected deposit address",
    !!depMatch,
    depMatch
      ? depMatch.amount + " " + depMatch.symbol + " transferred from " + depMatch.from + " to deposit address " + depMatch.to + "."
      : "No BSC USDT/USDC Transfer to the expected deposit address " + depositAddr + " was found in the deposit transaction." +
        (deposit.transfers.length
          ? " Transfers seen: " + deposit.transfers.map((t) => t.amount + " " + t.symbol + " " + t.from + " -> " + t.to).join("; ") + "."
          : ""),
  );

  const payMatch =
    payout.transfers.find((t) => known(t) && t.to === recipient) ?? null;
  payout.matchedTransfer = payMatch;
  add(
    "payout_to_recipient",
    "Payout transferred BSC USDT/USDC to the expected recipient",
    !!payMatch,
    payMatch
      ? payMatch.amount + " " + payMatch.symbol + " transferred from " + payMatch.from + " to recipient " + payMatch.to + "."
      : "No BSC USDT/USDC Transfer to the expected recipient " + recipient + " was found in the payout transaction." +
        (payout.transfers.length
          ? " Transfers seen: " + payout.transfers.map((t) => t.amount + " " + t.symbol + " " + t.from + " -> " + t.to).join("; ") + "."
          : ""),
  );

  const depositFrom = depMatch?.from ?? null;
  const payoutFrom = payMatch?.from ?? null;
  const diffFromPayer = !!payoutFrom && !!depositFrom && payoutFrom !== depositFrom;
  const diffFromDepositAddr = !!payoutFrom && payoutFrom !== depositAddr;
  const payoutNotFromRecipient = !!payoutFrom && payoutFrom !== recipient;
  const privacyBreakVerified =
    deposit.succeeded && payout.succeeded && !!depMatch && !!payMatch && diffFromPayer && diffFromDepositAddr;

  add(
    "privacy_break",
    "Payout came from a separate settlement address (onchain payer-to-recipient link broken)",
    privacyBreakVerified,
    !payoutFrom || !depositFrom
      ? "Privacy break could not be checked because the deposit or payout transfer did not match."
      : privacyBreakVerified
        ? "Payout sender " + payoutFrom + " differs from the depositor " + depositFrom + " and from the deposit address " + depositAddr + ". An observer of BSC sees a deposit to a one-time address and a payout from a different settlement address."
        : "Payout sender " + payoutFrom + " is the same as the depositor or the deposit address, so the payer-to-recipient link is not broken onchain.",
  );
  if (payMatch && !payoutNotFromRecipient) {
    checks.push({
      id: "payout_self_transfer",
      name: "Payout sender is not the recipient",
      passed: false,
      detail: "The payout transfer came from the recipient itself.",
    });
    reasons.push("The payout transfer came from the recipient itself.");
  }

  if (depMatch && payMatch && deposit.blockNumber !== null && payout.blockNumber !== null) {
    const ordered = payout.blockNumber >= deposit.blockNumber;
    checks.push({
      id: "ordering",
      name: "Payout was mined at or after the deposit",
      passed: ordered,
      detail: ordered
        ? "Deposit in block " + deposit.blockNumber + ", payout in block " + payout.blockNumber + " (" + (payout.blockNumber - deposit.blockNumber) + " blocks later)."
        : "Payout block " + payout.blockNumber + " is earlier than deposit block " + deposit.blockNumber + ".",
    });
    if (!ordered) reasons.push("Payout was mined before the deposit.");
  }

  const checkpoint = await checkpointPromise;
  checks.push({
    id: "transparency_checkpoint",
    name: "Live NEAR witnessed transparency log checkpoint",
    passed: !!checkpoint?.ok,
    detail: checkpoint?.ok
      ? "Checkpoint from " + checkpoint.origin + ", tree size " + checkpoint.treeSize + ", witnessed: " + (checkpoint.witnessed ? "yes" : "no") + "."
      : "Transparency log checkpoint was unreachable at verification time (BSC checks are unaffected).",
  });

  const valid =
    deposit.succeeded &&
    payout.succeeded &&
    !!depMatch &&
    !!payMatch &&
    privacyBreakVerified &&
    !(payMatch && !payoutNotFromRecipient) &&
    !reasons.length;

  return {
    valid,
    privacyBreakVerified,
    invoiceId: input.invoiceId || null,
    correlationId: input.correlationId || null,
    network: "BNB Smart Chain Mainnet",
    chainId: 56,
    rpcUsed,
    deposit,
    payout,
    privacyBreak: {
      depositFrom,
      depositAddress: depositAddr,
      payoutFrom,
      payoutTo: payMatch?.to ?? null,
      payoutFromDiffersFromDepositFrom: diffFromPayer,
      payoutFromDiffersFromDepositAddress: diffFromDepositAddr,
    },
    checks,
    reasons,
    transparencyCheckpoint: checkpoint,
    verifiedAt,
  };
}
