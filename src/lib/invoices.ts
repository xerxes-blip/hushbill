import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isBscSymbol, isValidEvmAddress, type BscSymbol } from "./bsc-assets";

export interface HushInvoice {
  id: string;
  reference: string;
  issuerName: string;
  recipient: string;
  asset: BscSymbol;
  amount: string;
  memo: string;
  createdAt: string;
  status: "OPEN" | "SETTLED_SAMPLE";
  isDemo?: boolean;
  shareToken?: string;
}

export const DEMO_INVOICES: HushInvoice[] = [
  {
    id: "INV-2026-4471",
    reference: "INV-2026-4471",
    issuerName: "Atlas Security Labs",
    recipient: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
    asset: "USDT",
    amount: "2500",
    memo: "Q4 Smart Contract Security Retainer — Confidential Treasury Settlement",
    createdAt: "2026-12-18T14:30:00.000Z",
    status: "SETTLED_SAMPLE",
    isDemo: true,
  },
  {
    id: "INV-2026-4472",
    reference: "INV-2026-4472",
    issuerName: "Solstice Media Studio",
    recipient: "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
    asset: "USDC",
    amount: "450",
    memo: "BNB Chain Privacy Launch Campaign — Creator Deliverable #3",
    createdAt: "2026-12-18T15:10:00.000Z",
    status: "OPEN",
    isDemo: true,
  },
  {
    id: "INV-2026-4473",
    reference: "INV-2026-4473",
    issuerName: "Meridian Validator Ops",
    recipient: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    asset: "BNB",
    amount: "1.25",
    memo: "Dedicated BSC Archive RPC & Monitoring — December Cycle",
    createdAt: "2026-12-18T16:00:00.000Z",
    status: "OPEN",
    isDemo: true,
  },
];

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "invoices.json");

const TEST_ONLY_SIGNING_SECRET = "hushbill-test-only-signing-secret";

function getSigningSecret(): string {
  const secret = process.env.HUSHBILL_SIGNING_SECRET;
  if (secret && secret.length >= 16) return secret;
  // Fail closed everywhere except unit tests: never sign with a public fallback secret.
  if (process.env.NODE_ENV === "test") return TEST_ONLY_SIGNING_SECRET;
  throw new Error("Server is missing HUSHBILL_SIGNING_SECRET.");
}

function signPayload(b64Payload: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(b64Payload)
    .digest("base64url")
    .slice(0, 16);
}

export function encodeInvoiceToken(invoice: Omit<HushInvoice, "shareToken">): string {
  const compact = {
    i: invoice.id,
    r: invoice.reference,
    n: invoice.issuerName,
    a: invoice.recipient,
    s: invoice.asset,
    m: invoice.amount,
    d: invoice.memo,
    t: invoice.createdAt,
  };
  const b64 = Buffer.from(JSON.stringify(compact), "utf8").toString("base64url");
  const sig = signPayload(b64);
  return `hb_${b64}.${sig}`;
}

export function decodeInvoiceToken(token: string): HushInvoice | null {
  if (!token.startsWith("hb_")) return null;
  const body = token.slice(3);
  const dot = body.lastIndexOf(".");
  if (dot <= 0) return null;
  const b64 = body.slice(0, dot);
  const sig = body.slice(dot + 1);
  if (sig !== signPayload(b64)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as {
      i?: string;
      r?: string;
      n?: string;
      a?: string;
      s?: string;
      m?: string;
      d?: string;
      t?: string;
    };
    if (
      !parsed.i ||
      !parsed.r ||
      !parsed.n ||
      !parsed.a ||
      !parsed.s ||
      !parsed.m ||
      !isBscSymbol(parsed.s) ||
      !isValidEvmAddress(parsed.a)
    ) {
      return null;
    }
    return {
      id: parsed.i,
      reference: parsed.r,
      issuerName: parsed.n,
      recipient: parsed.a,
      asset: parsed.s,
      amount: parsed.m,
      memo: parsed.d || "",
      createdAt: parsed.t || new Date().toISOString(),
      status: "OPEN",
      shareToken: token,
    };
  } catch {
    return null;
  }
}

function readStoredInvoices(): HushInvoice[] {
  try {
    if (!existsSync(DATA_FILE)) return [];
    const raw = readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HushInvoice[]) : [];
  } catch {
    return [];
  }
}

function writeStoredInvoices(invoices: HushInvoice[]): void {
  try {
    if (!existsSync(DATA_DIR)) {
      mkdirSync(DATA_DIR, { recursive: true });
    }
    writeFileSync(DATA_FILE, JSON.stringify(invoices.slice(0, 100), null, 2), "utf8");
  } catch {
    // On read-only serverless filesystems (e.g. Vercel), stateless hb_ tokens still work cleanly
  }
}

export function listAllInvoices(): HushInvoice[] {
  const stored = readStoredInvoices();
  const seen = new Set(stored.map((inv) => inv.id));
  const combined = [...stored, ...DEMO_INVOICES.filter((d) => !seen.has(d.id))];
  return combined;
}

export function findInvoiceById(idOrToken: string): HushInvoice | null {
  const trimmed = decodeURIComponent(idOrToken).trim();
  if (trimmed.startsWith("hb_")) {
    return decodeInvoiceToken(trimmed);
  }
  const all = listAllInvoices();
  return (
    all.find((inv) => inv.id.toLowerCase() === trimmed.toLowerCase()) ||
    all.find((inv) => inv.reference.toLowerCase() === trimmed.toLowerCase()) ||
    null
  );
}

export const MAX_INVOICE_AMOUNT = 10_000_000;

export interface CreateInvoiceInput {
  issuerName: string;
  reference: string;
  recipient: string;
  asset: string;
  amount: string;
  memo?: string;
}

export function createInvoice(input: CreateInvoiceInput): HushInvoice {
  const issuerName = input.issuerName.trim();
  const reference = input.reference.trim();
  const recipient = input.recipient.trim();
  const asset = input.asset.trim().toUpperCase();
  const amount = input.amount.trim();
  const memo = (input.memo || "").trim().slice(0, 240);

  if (issuerName.length < 2 || issuerName.length > 80) {
    throw new Error("Issuer name must be between 2 and 80 characters.");
  }
  if (!/^[A-Za-z0-9._:-]{3,64}$/.test(reference)) {
    throw new Error("Invoice reference must be 3-64 ASCII characters with no spaces (e.g., INV-2026-4475).");
  }
  if (!isValidEvmAddress(recipient)) {
    throw new Error("Recipient must be a valid non-burn BSC 0x EVM address.");
  }
  if (!isBscSymbol(asset)) {
    throw new Error("Asset must be USDT, USDC, or BNB on BSC.");
  }
  if (!/^\d+(\.\d{1,6})?$/.test(amount) || Number(amount) <= 0) {
    throw new Error("Amount must be a positive number (up to 6 decimal places).");
  }
  if (Number(amount) > MAX_INVOICE_AMOUNT) {
    throw new Error(`Amount must be at most ${MAX_INVOICE_AMOUNT.toLocaleString("en-US")}.`);
  }

  const base: Omit<HushInvoice, "shareToken"> = {
    id: reference,
    reference,
    issuerName,
    recipient,
    asset,
    amount,
    memo,
    createdAt: new Date().toISOString(),
    status: "OPEN",
  };
  const shareToken = encodeInvoiceToken(base);
  const full: HushInvoice = { ...base, shareToken };

  const existing = readStoredInvoices().filter((inv) => inv.id !== full.id);
  writeStoredInvoices([full, ...existing]);
  return full;
}
