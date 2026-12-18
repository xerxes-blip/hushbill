import { describe, expect, it } from "vitest";
import {
  BSC_ASSETS,
  fromAtomicUnits,
  isValidEvmAddress,
  toAtomicUnits,
} from "../bsc-assets";
import {
  createInvoice,
  decodeInvoiceToken,
  encodeInvoiceToken,
  findInvoiceById,
} from "../invoices";
import { DEFAULT_AUTO_PAYOUT_POLICY, evaluatePayoutPolicy } from "../policy";

describe("BSC Assets & Atomic Units", () => {
  it("converts decimal amounts to 18-decimal atomic units accurately", () => {
    expect(toAtomicUnits("1", 18)).toBe("1000000000000000000");
    expect(toAtomicUnits("0.1", 18)).toBe("100000000000000000");
    expect(toAtomicUnits("2500.5", 18)).toBe("2500500000000000000000");
  });

  it("formats atomic units back to clean human strings", () => {
    expect(fromAtomicUnits("2500000000000000000000", 18, 4)).toBe("2500");
    expect(fromAtomicUnits("44077817075492286646", 18, 4)).toBe("44.0778");
  });

  it("validates BSC EVM addresses and rejects zero/burn addresses", () => {
    expect(isValidEvmAddress("0x71C7656EC7ab88b098defB751B7401B5f6d8976F")).toBe(true);
    expect(isValidEvmAddress("0x0000000000000000000000000000000000000000")).toBe(false);
    expect(isValidEvmAddress("0x000000000000000000000000000000000000dEaD")).toBe(false);
    expect(isValidEvmAddress("not-an-address")).toBe(false);
  });

  it("exposes verified 1Click BSC asset IDs", () => {
    expect(BSC_ASSETS.BNB.assetId).toBe("nep141:bnb.omdep.near");
    expect(BSC_ASSETS.USDT.assetId).toContain("0x55d398326f99059ff775485246999027b3197955");
    expect(BSC_ASSETS.USDC.assetId).toContain("0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d");
  });
});

describe("Stateless Signed Invoices", () => {
  it("encodes and decodes HMAC-signed hb_ invoice tokens", () => {
    const token = encodeInvoiceToken({
      id: "INV-2026-9001",
      reference: "INV-2026-9001",
      issuerName: "Test Studio",
      recipient: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
      asset: "USDT",
      amount: "750",
      memo: "Audit milestone",
      createdAt: "2026-12-18T17:00:00.000Z",
      status: "OPEN",
    });
    expect(token.startsWith("hb_")).toBe(true);

    const decoded = decodeInvoiceToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.reference).toBe("INV-2026-9001");
    expect(decoded?.asset).toBe("USDT");
    expect(decoded?.amount).toBe("750");

    // Tampered signature must fail
    const tampered = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
    expect(decodeInvoiceToken(tampered)).toBeNull();
  });

  it("resolves pre-loaded demo invoices by ID", () => {
    const demo = findInvoiceById("INV-2026-4471");
    expect(demo).not.toBeNull();
    expect(demo?.issuerName).toBe("Atlas Security Labs");
  });

  it("rejects invalid invoice inputs", () => {
    expect(() =>
      createInvoice({
        issuerName: "Valid Team",
        reference: "bad ref with spaces",
        recipient: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
        asset: "USDT",
        amount: "100",
      })
    ).toThrow();
  });
});

describe("Passkey Auto-Payout Policy Guard", () => {
  const sampleInvoice = {
    asset: "USDT" as const,
    amount: "2500",
    recipient: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
    reference: "INV-2026-4471",
  };

  it("allows compliant invoices and enforces timelock for >= $1,000", () => {
    const res = evaluatePayoutPolicy(DEFAULT_AUTO_PAYOUT_POLICY, sampleInvoice, 2500);
    expect(res.allowed).toBe(true);
    expect(res.requiresTimelock).toBe(true);
    expect(res.timelockSeconds).toBe(300);
  });

  it("blocks invoices immediately when emergency agent_freeze is active", () => {
    const res = evaluatePayoutPolicy(
      { ...DEFAULT_AUTO_PAYOUT_POLICY, frozen: true },
      sampleInvoice,
      2500
    );
    expect(res.allowed).toBe(false);
    expect(res.reasons[0]).toContain("agent_freeze");
  });

  it("blocks invoices exceeding per-invoice USD cap or non-allowlisted asset", () => {
    const res = evaluatePayoutPolicy(
      { ...DEFAULT_AUTO_PAYOUT_POLICY, perInvoiceUsdCap: 1000, allowedAssets: ["USDC"] },
      sampleInvoice,
      2500
    );
    expect(res.allowed).toBe(false);
    expect(res.reasons.length).toBe(2);
  });
});
