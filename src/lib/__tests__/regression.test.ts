import { describe, expect, it } from "vitest";
import {
  computeSampleCommitment,
  SAMPLE_VERIFIED_RECEIPTS,
  verifyReceiptOrReference,
} from "../receipts";
import { suggestInputAmount } from "../quote-amounts";
import { createInvoice, MAX_INVOICE_AMOUNT } from "../invoices";

type AnyObj = Record<string, any>;

function sample(ref: string): AnyObj {
  const s = SAMPLE_VERIFIED_RECEIPTS.find((x) => x.reference === ref);
  if (!s) throw new Error("missing sample " + ref);
  return JSON.parse(JSON.stringify(s.receipt));
}

const ADDR = "0x71C7656EC7ab88b098defB751B7401B5f6d8976F";

describe("Receipt verifier — built-in samples", () => {
  for (const ref of ["INV-2026-4471", "INV-2026-4472", "INV-2026-4473"]) {
    it("verifies " + ref + " by reference as SAMPLE_DEMO", async () => {
      const r = await verifyReceiptOrReference({ reference: ref, expectedReference: ref });
      expect(r.verified).toBe(true);
      expect(r.mode).toBe("SAMPLE_DEMO");
      expect(r.statusLabel).toBe("SAMPLE_VERIFIED");
    });

    it("verifies pasted " + ref + " JSON as SAMPLE_DEMO (never LIVE)", async () => {
      const r = await verifyReceiptOrReference({ receiptJson: sample(ref) });
      expect(r.verified).toBe(true);
      expect(r.mode).toBe("SAMPLE_DEMO");
      expect(r.statusLabel).not.toBe("PROVEN");
    });
  }

  it("has a real SHA-256 commitment matching the canonical payload", () => {
    for (const s of SAMPLE_VERIFIED_RECEIPTS) {
      const { commitment, ...rest } = s.receipt;
      expect(commitment).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(computeSampleCommitment(rest as Parameters<typeof computeSampleCommitment>[0])).toBe(commitment);
    }
  });
});

describe("Receipt verifier — tampering is always rejected", () => {
  const rejected = (r: { verified: boolean; statusLabel: string }) => {
    expect(r.verified).toBe(false);
    expect(r.statusLabel).not.toBe("PROVEN");
    expect(r.statusLabel).not.toBe("SAMPLE_VERIFIED");
  };

  it("rejects tampered amount", async () => {
    const s = sample("INV-2026-4471");
    s.terms.amount = "999999000000000000000000";
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects tampered amount even if attacker recomputes the commitment", async () => {
    const s = sample("INV-2026-4471");
    s.terms.amount = "999999000000000000000000";
    const { commitment, ...rest } = s;
    s.commitment = computeSampleCommitment(rest as Parameters<typeof computeSampleCommitment>[0]);
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects tampered settlement ID", async () => {
    const s = sample("INV-2026-4471");
    s.terms.intent_hash = "intents:far:deadbeefdeadbeefdeadbeefdeadbeefdeadbeef";
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects tampered recipient and reference", async () => {
    const s = sample("INV-2026-4471");
    s.terms.recipient = "0x0000000000000000000000000000000000000001";
    s.terms.reference = "INV-FAKE-9999";
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects tampered commitment", async () => {
    const s = sample("INV-2026-4472");
    s.commitment = "sha256:" + "0".repeat(64);
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects missing opening", async () => {
    const s = sample("INV-2026-4472");
    delete s.opening;
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects tampered origin", async () => {
    const s = sample("INV-2026-4473");
    s.origin = "evil.example.com/log";
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects a fabricated sample-shaped receipt", async () => {
    const s = sample("INV-2026-4473");
    s.terms.reference = "INV-FAKE";
    s.terms.amount = "1000000000000000000";
    rejected(await verifyReceiptOrReference({ receiptJson: s }));
  });

  it("rejects a fabricated official-shaped receipt (not in the log)", async () => {
    const fabricated = {
      version: 1,
      origin: "api.agentsonintents.com/log",
      leaf_index: "1",
      opening: "not-a-real-opening",
      terms: JSON.stringify({ type: "withdraw", chain: "bsc", asset: "x", amount: "1", recipient: ADDR, confidential: true, reference: "INV-FAKE" }),
    };
    rejected(await verifyReceiptOrReference({ receiptJson: fabricated }));
  });

  it("rejects the legacy demo receipt shape", async () => {
    const legacy = {
      version: 1,
      origin: "api.agentsonintents.com/log",
      leaf_index: 16842,
      opening: { correlation_id: "op_x", settled_at: "2026-12-18T14:36:12.000Z", commitment: "sha256:9c41" },
      terms: { type: "withdraw", chain: "bsc", amount: "2500000000000000000000", confidential: true, reference: "INV-2026-4471", intent_hash: "intents:far:8b3f" },
    };
    rejected(await verifyReceiptOrReference({ receiptJson: legacy }));
  });

  it("rejects array and null receipt payloads without throwing", async () => {
    rejected(await verifyReceiptOrReference({ receiptJson: [1, 2] }));
    rejected(await verifyReceiptOrReference({ receiptJson: null }));
    rejected(await verifyReceiptOrReference({ receiptJson: "string" }));
  });

  it("rejects unknown references", async () => {
    rejected(await verifyReceiptOrReference({ reference: "INV-UNKNOWN-1" }));
  });

  it("rejects a sample whose reference does not match the expected reference", async () => {
    rejected(await verifyReceiptOrReference({ reference: "INV-2026-4471", expectedReference: "INV-2026-4472" }));
  });
});

describe("Asset-switch suggested amounts", () => {
  it("4471 (2500 USDT) paid with USDC suggests ~2500 USDC", () => {
    expect(suggestInputAmount({ amount: "2500", asset: "USDT" }, "USDC")).toBe("2500");
  });
  it("4471 (2500 USDT) paid with BNB suggests ~5.68 BNB", () => {
    const v = Number(suggestInputAmount({ amount: "2500", asset: "USDT" }, "BNB"));
    expect(v).toBeGreaterThan(5);
    expect(v).toBeLessThan(6.5);
  });
  it("4472 (450 USDC) paid with BNB suggests ~1.02 BNB", () => {
    const v = Number(suggestInputAmount({ amount: "450", asset: "USDC" }, "BNB"));
    expect(v).toBeGreaterThan(0.9);
    expect(v).toBeLessThan(1.2);
  });
  it("4473 (1.25 BNB) paid with USDT suggests ~550 USDT", () => {
    const v = Number(suggestInputAmount({ amount: "1.25", asset: "BNB" }, "USDT"));
    expect(v).toBeGreaterThan(500);
    expect(v).toBeLessThan(600);
  });
});

describe("Invoice amount cap", () => {
  const base = { issuerName: "Cap Test", recipient: ADDR, asset: "USDT" };
  it("rejects absurd amounts", () => {
    expect(() => createInvoice({ ...base, reference: "INV-CAP-1", amount: "99999999999999999999999" })).toThrow(/at most/);
    expect(() => createInvoice({ ...base, reference: "INV-CAP-2", amount: String(MAX_INVOICE_AMOUNT + 1) })).toThrow(/at most/);
  });
  it("accepts amounts within range", () => {
    const inv = createInvoice({ ...base, reference: "INV-CAP-OK", amount: "10000000" });
    expect(inv.amount).toBe("10000000");
  });
});
