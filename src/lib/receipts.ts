import { createHash, timingSafeEqual } from "node:crypto";
import {
  fetchWitnessCheckpoint,
  logTileReader,
  LogUnavailableError,
  NoteError,
  parseReceiptTerms,
  ProofError,
  ReceiptNotCoveredError,
  verifyReceipt,
  type Receipt,
} from "@near-intents-agent-api/sdk";
import { BSC_ASSETS, fromAtomicUnits, type BscSymbol } from "./bsc-assets";
import {
  fetchTransparencyCheckpoint,
  LOG_ORIGIN,
  WITNESS_PUBLIC_KEY,
  type TransparencyCheckpoint,
} from "./near-intents";

const AGENT_API_URL = process.env.NEAR_INTENTS_AGENT_API_URL || "https://api.agentsonintents.com";
const LOG_URL = process.env.NEAR_INTENTS_LOG_URL || "https://log.agentsonintents.com";

export const SAMPLE_FORMAT = "hushbill-sample-receipt-v1";
const SAMPLE_PREFIX = "hushbill-sample-v1:";

/** Deterministic JSON: object keys sorted recursively, arrays kept in order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

export interface SampleTerms {
  type: "withdraw";
  chain: "bsc";
  asset: string;
  amount: string;
  amount_out: string;
  recipient: string;
  confidential: true;
  reference: string;
  intent_hash: string;
}

export interface SampleReceipt {
  format: typeof SAMPLE_FORMAT;
  version: 1;
  origin: string;
  leaf_index: number;
  opening: {
    correlation_id: string;
    settled_at: string;
    salt: string;
  };
  terms: SampleTerms;
  commitment: string;
}

interface SampleSeed {
  id: string;
  label: string;
  reference: string;
  humanAmount: string;
  assetSymbol: BscSymbol;
  leaf_index: number;
  correlation_id: string;
  settled_at: string;
  terms: SampleTerms;
}

/**
 * Sample receipts are HushBill demo artifacts, NOT entries in the NEAR transparency log.
 * Each one carries a real SHA-256 commitment over its canonical disclosed payload + opening salt,
 * and the verifier pins the expected digest below, so any edit breaks verification.
 */
const SAMPLE_SEEDS: SampleSeed[] = [
  {
    id: "INV-2026-4471",
    label: "Atlas Security Labs — 2,500 USDT Retainer (Sample Receipt)",
    reference: "INV-2026-4471",
    humanAmount: "2,500 USDT",
    assetSymbol: "USDT",
    leaf_index: 16842,
    correlation_id: "op_01jf8w9x2m7k4p9q3r6s8t1v0w",
    settled_at: "2026-12-18T14:36:12.000Z",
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
  {
    id: "INV-2026-4472",
    label: "Solstice Media Studio — 450 USDC Creator Payout (Sample Receipt)",
    reference: "INV-2026-4472",
    humanAmount: "450 USDC",
    assetSymbol: "USDC",
    leaf_index: 17019,
    correlation_id: "op_01jf91c4n8p2q5r7s9t0u3v6wx",
    settled_at: "2026-12-18T15:18:44.000Z",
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
  {
    id: "INV-2026-4473",
    label: "Meridian Validator Ops — 1.25 BNB Infrastructure Invoice (Sample Receipt)",
    reference: "INV-2026-4473",
    humanAmount: "1.25 BNB",
    assetSymbol: "BNB",
    leaf_index: 17155,
    correlation_id: "op_01jf93k7m2n5p8q1r4s6t9v2xz",
    settled_at: "2026-12-18T16:07:31.000Z",
    terms: {
      type: "withdraw",
      chain: "bsc",
      asset: BSC_ASSETS.BNB.assetId,
      amount: "1250000000000000000",
      amount_out: "1249900000000000000",
      recipient: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
      confidential: true,
      reference: "INV-2026-4473",
      intent_hash: "intents:far:5a1d8c3f7b2e9a0d4c6f8b1e3a5d7c9f2b4e6a8c",
    },
  },
];

function sampleSalt(seed: SampleSeed): string {
  return sha256Hex(SAMPLE_PREFIX + "salt:" + seed.reference + ":" + seed.correlation_id);
}

export function computeSampleCommitment(r: Omit<SampleReceipt, "commitment">): string {
  const payload = {
    format: r.format,
    version: r.version,
    origin: r.origin,
    leaf_index: r.leaf_index,
    opening: r.opening,
    terms: r.terms,
  };
  return "sha256:" + sha256Hex(SAMPLE_PREFIX + canonicalJson(payload));
}

function buildSample(seed: SampleSeed): SampleReceipt {
  const base: Omit<SampleReceipt, "commitment"> = {
    format: SAMPLE_FORMAT,
    version: 1,
    origin: LOG_ORIGIN,
    leaf_index: seed.leaf_index,
    opening: {
      correlation_id: seed.correlation_id,
      settled_at: seed.settled_at,
      salt: sampleSalt(seed),
    },
    terms: seed.terms,
  };
  return { ...base, commitment: computeSampleCommitment(base) };
}

export interface VerifiedSampleReceipt {
  id: string;
  label: string;
  reference: string;
  humanAmount: string;
  assetSymbol: BscSymbol;
  receipt: SampleReceipt;
}

export const SAMPLE_VERIFIED_RECEIPTS: VerifiedSampleReceipt[] = SAMPLE_SEEDS.map((seed) => ({
  id: seed.id,
  label: seed.label,
  reference: seed.reference,
  humanAmount: seed.humanAmount,
  assetSymbol: seed.assetSymbol,
  receipt: buildSample(seed),
}));

/** Pinned digests of the built-in samples (computed once from the seeds above). */
const PINNED_SAMPLE_DIGESTS: ReadonlyMap<string, string> = new Map(
  SAMPLE_VERIFIED_RECEIPTS.map((s) => [s.reference, s.receipt.commitment])
);

export type VerificationMode = "LIVE_LOG_PROOF" | "SAMPLE_DEMO";

export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ReceiptVerificationResult {
  verified: boolean;
  mode: VerificationMode;
  statusLabel: "PROVEN" | "SAMPLE_VERIFIED" | "INVALID" | "NOT_COVERED" | "LOG_UNAVAILABLE";
  checks: CheckResult[];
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
    if (item.assetId === assetId) return { symbol: item.symbol, decimals: item.decimals };
  }
  return { symbol: assetId || "—", decimals: 18 };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function looksLikeSample(r: Record<string, unknown>): boolean {
  if (r.format === SAMPLE_FORMAT) return true;
  if (typeof r.commitment === "string") return true;
  // Legacy demo shape shipped before this fix: object terms + object opening with a sha256 commitment.
  if (isPlainObject(r.opening) && typeof r.opening.commitment === "string") return true;
  return false;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

type Terms = Record<string, unknown>;

function settlementOf(terms: Terms): string {
  for (const k of [
    "intent_hash",
    "transfer_intent_hash",
    "settlement_tx_hash",
    "destination_tx_hash",
    "tx_hash",
    "receipt_hash",
    "order_id",
  ]) {
    if (typeof terms[k] === "string" && (terms[k] as string).length > 0) return terms[k] as string;
  }
  return "";
}

function provedFrom(
  terms: Terms,
  extra: { correlationId: string; settledAt: string; leafIndex: number }
) {
  const assetId = str(terms.asset) || str(terms.destination_asset) || str(terms.origin_asset);
  const meta = formatAssetDisplay(assetId);
  const amount = str(terms.amount) || str(terms.amount_out);
  return {
    reference: str(terms.reference) || "—",
    type: str(terms.type) || "—",
    asset: meta.symbol,
    amountAtomic: amount || "0",
    amountFormatted: amount ? fromAtomicUnits(amount, meta.decimals, 4) + " " + meta.symbol : "0",
    recipient: str(terms.recipient) || "—",
    chain: (str(terms.chain) || "bsc").toUpperCase(),
    confidential: terms.confidential === true,
    settlementId: settlementOf(terms) || "—",
    correlationId: extra.correlationId || "—",
    settledAt: extra.settledAt || "—",
    leafIndex: extra.leafIndex,
  };
}

function fail(
  checkpoint: TransparencyCheckpoint,
  mode: VerificationMode,
  checks: CheckResult[],
  error: string,
  provedFields: ReceiptVerificationResult["provedFields"] = null,
  statusLabel: ReceiptVerificationResult["statusLabel"] = "INVALID"
): ReceiptVerificationResult {
  return {
    verified: false,
    mode,
    statusLabel,
    checks,
    checkpoint,
    provedFields,
    hiddenFields: ALWAYS_HIDDEN_FIELDS,
    error,
  };
}

function verifySample(
  raw: Record<string, unknown>,
  checkpoint: TransparencyCheckpoint,
  expectedReference?: string
): ReceiptVerificationResult {
  const mode: VerificationMode = "SAMPLE_DEMO";
  const checks: CheckResult[] = [];

  const opening = raw.opening;
  const terms = raw.terms;
  const hasOpening =
    isPlainObject(opening) &&
    typeof opening.salt === "string" &&
    opening.salt.length > 0 &&
    typeof opening.correlation_id === "string" &&
    typeof opening.settled_at === "string";
  checks.push({
    name: "Sample Opening Present (salt + disclosed fields)",
    passed: hasOpening,
    detail: hasOpening
      ? "Opening carries correlation_id, settled_at and the sample salt"
      : "Receipt has no valid opening (salt + correlation_id + settled_at) — rejected",
  });

  const structureOk =
    raw.format === SAMPLE_FORMAT &&
    raw.version === 1 &&
    typeof raw.origin === "string" &&
    typeof raw.leaf_index === "number" &&
    isPlainObject(terms) &&
    typeof raw.commitment === "string";
  checks.push({
    name: "Sample Schema (" + SAMPLE_FORMAT + ")",
    passed: structureOk,
    detail: structureOk
      ? "Well-formed HushBill sample receipt"
      : "Not a well-formed HushBill sample receipt (format/version/origin/leaf_index/terms/commitment)",
  });

  if (!hasOpening || !structureOk) {
    return fail(checkpoint, mode, checks, "Sample receipt is incomplete or malformed.");
  }

  const sample = raw as unknown as SampleReceipt;
  const recomputed = computeSampleCommitment({
    format: sample.format,
    version: sample.version,
    origin: sample.origin,
    leaf_index: sample.leaf_index,
    opening: {
      correlation_id: sample.opening.correlation_id,
      settled_at: sample.opening.settled_at,
      salt: sample.opening.salt,
    },
    terms: sample.terms,
  });
  const commitmentOk = safeEqualHex(recomputed, sample.commitment);
  checks.push({
    name: "SHA-256 Commitment Opening",
    passed: commitmentOk,
    detail: commitmentOk
      ? "Recomputed SHA-256 over canonical payload + opening salt matches receipt.commitment (" +
        sample.commitment.slice(0, 21) +
        "…)"
      : "Recomputed SHA-256 does not match receipt.commitment — a disclosed field or the opening was modified",
  });

  const ref = str((terms as Terms).reference);
  const pinned = PINNED_SAMPLE_DIGESTS.get(ref);
  const pinnedOk = Boolean(pinned) && safeEqualHex(pinned as string, sample.commitment);
  checks.push({
    name: "Pinned Sample Digest",
    passed: pinnedOk,
    detail: pinnedOk
      ? "Commitment matches the pinned digest for built-in sample " + ref
      : pinned
        ? "Commitment differs from the pinned digest for " + ref + " — sample was altered"
        : "No built-in sample exists for reference " + (ref || "(none)"),
  });

  const originOk = sample.origin === LOG_ORIGIN;
  checks.push({
    name: "Pinned Log Origin",
    passed: originOk,
    detail: originOk ? "Matched pinned origin " + LOG_ORIGIN : "Expected " + LOG_ORIGIN + ", received " + String(sample.origin),
  });

  const confidentialOk = (terms as Terms).confidential === true;
  checks.push({
    name: "Confidential Route Enforced",
    passed: confidentialOk,
    detail: confidentialOk ? "Confidential settlement route" : "Non-confidential route",
  });

  if (expectedReference) {
    const ok = ref.toLowerCase() === expectedReference.trim().toLowerCase();
    checks.push({
      name: "Invoice Reference Match",
      passed: ok,
      detail: ok ? "Receipt reference matches expected " + expectedReference : "Expected " + expectedReference + ", got " + (ref || "none"),
    });
  }

  const proved = provedFrom(terms as Terms, {
    correlationId: sample.opening.correlation_id,
    settledAt: sample.opening.settled_at,
    leafIndex: sample.leaf_index,
  });

  const allPassed = checks.every((c) => c.passed);
  if (!allPassed) {
    return fail(checkpoint, mode, checks, "Sample receipt failed verification.", proved);
  }
  return {
    verified: true,
    mode,
    statusLabel: "SAMPLE_VERIFIED",
    checks,
    checkpoint,
    provedFields: proved,
    hiddenFields: ALWAYS_HIDDEN_FIELDS,
  };
}

async function verifyLive(
  raw: Record<string, unknown>,
  checkpoint: TransparencyCheckpoint,
  expectedReference?: string
): Promise<ReceiptVerificationResult> {
  const mode: VerificationMode = "LIVE_LOG_PROOF";
  const checks: CheckResult[] = [];

  const shapeOk =
    raw.version === 1 &&
    typeof raw.origin === "string" &&
    typeof raw.leaf_index === "string" &&
    typeof raw.opening === "string" &&
    typeof raw.terms === "string";
  checks.push({
    name: "Official Receipt Shape (v1)",
    passed: shapeOk,
    detail: shapeOk
      ? "version 1 with string leaf_index, opening and terms (NEAR Agent API receipt format)"
      : "Not an official NEAR Agent API receipt: opening, terms and leaf_index must be the strings issued by the Agent API",
  });
  if (!shapeOk) {
    return fail(checkpoint, mode, checks, "Receipt is not in the official NEAR Agent API format.");
  }

  const receipt = raw as unknown as Receipt;
  let terms: Terms = {};
  try {
    terms = parseReceiptTerms(receipt.terms) as unknown as Terms;
    checks.push({ name: "Canonical Terms Parsed", passed: true, detail: "Terms decode as a " + str(terms.type) + " receipt" });
  } catch (e) {
    checks.push({ name: "Canonical Terms Parsed", passed: false, detail: e instanceof Error ? e.message : "Terms are not canonical receipt terms" });
    return fail(checkpoint, mode, checks, "Receipt terms are malformed.");
  }

  let trusted;
  try {
    trusted = await fetchWitnessCheckpoint(AGENT_API_URL, LOG_ORIGIN, WITNESS_PUBLIC_KEY);
    checks.push({
      name: "Witnessed Checkpoint (pinned witness key)",
      passed: true,
      detail: "Fetched witness-signed checkpoint for " + LOG_ORIGIN + " (tree size #" + trusted.size.toString() + ")",
    });
  } catch (e) {
    checks.push({
      name: "Witnessed Checkpoint (pinned witness key)",
      passed: false,
      detail: "Could not fetch or verify the witnessed checkpoint: " + (e instanceof Error ? e.message : "unknown error"),
    });
    return fail(checkpoint, mode, checks, "Transparency log checkpoint unavailable.", null, "LOG_UNAVAILABLE");
  }

  try {
    const verified = await verifyReceipt(receipt, {
      origin: LOG_ORIGIN,
      trusted,
      readTile: logTileReader(LOG_URL.replace(/\/?$/, "/")),
    });
    checks.push({
      name: "Opening Commits To Terms",
      passed: true,
      detail: "Receipt opening is a canonical execute.receipt opening whose evidenceHash equals SHA-256 of the terms",
    });
    checks.push({
      name: "Merkle Inclusion Proof",
      passed: true,
      detail:
        "Leaf #" + verified.leafIndex.toString() + " is included under the witnessed root (tree size #" + trusted.size.toString() + ")",
    });

    const vt = verified.terms as unknown as Terms;
    const confidentialOk = vt.confidential === true;
    checks.push({
      name: "Confidential Route Enforced",
      passed: confidentialOk,
      detail: confidentialOk ? "Settled via NEAR Confidential Intents" : "Non-confidential legacy public balance route",
    });
    if (expectedReference) {
      const ref = str(vt.reference);
      const ok = ref === expectedReference.trim();
      checks.push({
        name: "Invoice Reference Match",
        passed: ok,
        detail: ok ? "Receipt reference matches expected " + expectedReference : "Expected " + expectedReference + ", got " + (ref || "none"),
      });
    }
    const proved = provedFrom(vt, {
      correlationId: verified.correlationId,
      settledAt: verified.settledAt,
      leafIndex: Number(verified.leafIndex),
    });
    const allPassed = checks.every((c) => c.passed);
    if (!allPassed) return fail(checkpoint, mode, checks, "Receipt verified in the log but does not match the expected payment.", proved);
    return {
      verified: true,
      mode,
      statusLabel: "PROVEN",
      checks,
      checkpoint,
      provedFields: proved,
      hiddenFields: ALWAYS_HIDDEN_FIELDS,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "verification failed";
    if (e instanceof ReceiptNotCoveredError) {
      checks.push({ name: "Merkle Inclusion Proof", passed: false, detail: "Leaf is not covered by the current witnessed checkpoint yet: " + msg });
      return fail(checkpoint, mode, checks, msg, null, "NOT_COVERED");
    }
    if (e instanceof LogUnavailableError) {
      checks.push({ name: "Merkle Inclusion Proof", passed: false, detail: "Log tiles unavailable: " + msg });
      return fail(checkpoint, mode, checks, msg, null, "LOG_UNAVAILABLE");
    }
    const openingProblem = e instanceof NoteError;
    checks.push({
      name: openingProblem ? "Opening Commits To Terms" : "Merkle Inclusion Proof",
      passed: false,
      detail: (e instanceof NoteError || e instanceof ProofError ? "Rejected: " : "Rejected: ") + msg,
    });
    return fail(checkpoint, mode, checks, msg);
  }
}

export async function verifyReceiptOrReference(input: {
  receiptJson?: unknown;
  reference?: string;
  expectedReference?: string;
}): Promise<ReceiptVerificationResult> {
  const checkpoint = await fetchTransparencyCheckpoint();

  if (input.receiptJson !== undefined && input.receiptJson !== null) {
    const raw = input.receiptJson;
    if (!isPlainObject(raw)) {
      return fail(checkpoint, "LIVE_LOG_PROOF", [
        { name: "Receipt Payload", passed: false, detail: "Receipt must be a JSON object." },
      ], "Receipt must be a JSON object.");
    }
    if (looksLikeSample(raw)) return verifySample(raw, checkpoint, input.expectedReference);
    return verifyLive(raw, checkpoint, input.expectedReference);
  }

  if (input.reference && input.reference.trim()) {
    const ref = input.reference.trim().toLowerCase();
    const sample = SAMPLE_VERIFIED_RECEIPTS.find(
      (s) => s.reference.toLowerCase() === ref || s.receipt.opening.correlation_id.toLowerCase() === ref
    );
    if (sample) {
      return verifySample(sample.receipt as unknown as Record<string, unknown>, checkpoint, input.expectedReference);
    }
    return fail(
      checkpoint,
      "SAMPLE_DEMO",
      [
        {
          name: "Receipt Lookup",
          passed: false,
          detail:
            "No built-in sample matches this reference. Live receipts are verified from the receipt JSON issued by the NEAR Agent API — paste it in the JSON tab.",
        },
      ],
      "Receipt not found."
    );
  }

  return fail(
    checkpoint,
    "LIVE_LOG_PROOF",
    [{ name: "Receipt Payload", passed: false, detail: "Provide a receipt JSON or an invoice reference." }],
    "No receipt or reference provided."
  );
}
