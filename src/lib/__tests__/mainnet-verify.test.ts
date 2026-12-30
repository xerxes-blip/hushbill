import { describe, expect, it } from "vitest";
import {
  decodeTransferLogs,
  formatUnits,
  parseMainnetInput,
  verifyMainnetSettlement,
  MainnetInputError,
  LIVE_MAINNET_SETTLEMENT,
  TRANSFER_TOPIC,
} from "../mainnet-verify";
import type { TransparencyCheckpoint } from "../near-intents";

const DEPOSIT = LIVE_MAINNET_SETTLEMENT.depositTxHash;
const PAYOUT = LIVE_MAINNET_SETTLEMENT.payoutTxHash;
const DEP_ADDR = LIVE_MAINNET_SETTLEMENT.expectedDepositAddress.toLowerCase();
const RECIPIENT = LIVE_MAINNET_SETTLEMENT.expectedRecipient.toLowerCase();
const PAYER = RECIPIENT;
const SETTLER = "0x073c8a225c8cf9d3f9157f5c1a1dbe02407f5720";
const USDT = "0x55d398326f99059ff775485246999027b3197955";
const USDC = "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d";

const pad = (a: string) => "0x" + "0".repeat(24) + a.slice(2).toLowerCase();

function transfer(token: string, from: string, to: string, atomicHex: string) {
  return { address: token, topics: [TRANSFER_TOPIC, pad(from), pad(to)], data: "0x" + atomicHex };
}

const depositReceipt = {
  status: "0x1",
  blockNumber: "0x87c4bf9",
  from: PAYER,
  to: USDT,
  logs: [transfer(USDT, PAYER, DEP_ADDR, "1bc16d674ec80000")],
};

const payoutReceipt = {
  status: "0x1",
  blockNumber: "0x87c4ca5",
  from: "0xae6118f695e078da03d7c59ad84a6a810d37b707",
  to: SETTLER,
  logs: [transfer(USDC, SETTLER, RECIPIENT, "1b949fee3c626fca")],
};

const checkpoint: TransparencyCheckpoint = {
  ok: true,
  origin: "api.agentsonintents.com/log",
  treeSize: 25000,
  rootHash: "abc",
  witnessed: true,
  witnessKey: "k",
  rawLines: 4,
  checkedAt: new Date().toISOString(),
};

function mockFetch(receipts: Record<string, unknown>, opts?: { failFirst?: boolean }) {
  const calls: string[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push(String(url));
    if (opts?.failFirst && String(url).includes("publicnode")) {
      return new Response("down", { status: 503 });
    }
    const body = JSON.parse(String(init?.body));
    if (body.method === "eth_chainId") {
      return Response.json({ jsonrpc: "2.0", id: 1, result: "0x38" });
    }
    const h = body.params[0];
    return Response.json({ jsonrpc: "2.0", id: 1, result: receipts[h] ?? null });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const input = { ...LIVE_MAINNET_SETTLEMENT };

describe("mainnet verifier input validation", () => {
  it("accepts the live HB-2026-LIVE-01 input", () => {
    const p = parseMainnetInput(input);
    expect(p.depositTxHash).toBe(DEPOSIT);
    expect(p.invoiceId).toBe("HB-2026-LIVE-01");
  });

  it("rejects an invalid tx hash format", () => {
    expect(() => parseMainnetInput({ ...input, depositTxHash: "0x1234" })).toThrow(MainnetInputError);
    expect(() => parseMainnetInput({ ...input, payoutTxHash: "not-a-hash" })).toThrow(/payoutTxHash/);
  });

  it("rejects invalid addresses and non-object bodies", () => {
    expect(() => parseMainnetInput({ ...input, expectedRecipient: "0xabc" })).toThrow(/expectedRecipient/);
    expect(() => parseMainnetInput(null)).toThrow(MainnetInputError);
    expect(() => parseMainnetInput([1])).toThrow(MainnetInputError);
  });

  it("rejects identical deposit and payout hashes", () => {
    expect(() => parseMainnetInput({ ...input, payoutTxHash: DEPOSIT })).toThrow(/different/);
  });
});

describe("receipt log parsing", () => {
  it("decodes ERC-20 Transfer logs with symbols and amounts", () => {
    const t = decodeTransferLogs(depositReceipt.logs);
    expect(t).toHaveLength(1);
    expect(t[0].symbol).toBe("USDT");
    expect(t[0].amount).toBe("2.0");
    expect(t[0].to).toBe(DEP_ADDR);
    const p = decodeTransferLogs(payoutReceipt.logs);
    expect(p[0].symbol).toBe("USDC");
    expect(p[0].amount).toBe("1.987389");
    expect(p[0].from).toBe(SETTLER);
  });

  it("ignores non-transfer logs and malformed data", () => {
    expect(decodeTransferLogs([{ address: USDT, topics: ["0x1234"], data: "0x" }])).toEqual([]);
    expect(decodeTransferLogs(undefined)).toEqual([]);
  });

  it("formats units", () => {
    expect(formatUnits(0n, 18)).toBe("0.0");
    expect(formatUnits(1500000000000000000n, 18)).toBe("1.5");
  });
});

describe("verifyMainnetSettlement", () => {
  it("verifies the real HB-2026-LIVE-01 settlement shape", async () => {
    const { impl } = mockFetch({ [DEPOSIT]: depositReceipt, [PAYOUT]: payoutReceipt });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.valid).toBe(true);
    expect(r.privacyBreakVerified).toBe(true);
    expect(r.deposit?.matchedTransfer?.amount).toBe("2.0");
    expect(r.deposit?.matchedTransfer?.symbol).toBe("USDT");
    expect(r.payout?.matchedTransfer?.amount).toBe("1.987389");
    expect(r.payout?.matchedTransfer?.symbol).toBe("USDC");
    expect(r.deposit?.blockNumber).toBe(142363641);
    expect(r.payout?.matchedTransfer?.from).toBe(SETTLER);
    expect(r.transparencyCheckpoint?.treeSize).toBe(25000);
    expect(r.correlationId).toBe("02b5b72b-1090-45ef-b1ec-f65843cb97bf");
    expect(r.reasons).toEqual([]);
  });

  it("falls back to the second RPC when the first fails", async () => {
    const { impl, calls } = mockFetch({ [DEPOSIT]: depositReceipt, [PAYOUT]: payoutReceipt }, { failFirst: true });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.valid).toBe(true);
    expect(r.rpcUsed).toContain("binance");
    expect(calls.some((c) => c.includes("publicnode"))).toBe(true);
  });

  it("fails when the payout went to the wrong recipient", async () => {
    const wrong = {
      ...payoutReceipt,
      logs: [transfer(USDC, SETTLER, "0x1111111111111111111111111111111111111111", "1b949fee3c626fca")],
    };
    const { impl } = mockFetch({ [DEPOSIT]: depositReceipt, [PAYOUT]: wrong });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.valid).toBe(false);
    expect(r.privacyBreakVerified).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/expected recipient/);
  });

  it("fails when the deposit went to a different deposit address", async () => {
    const wrong = { ...depositReceipt, logs: [transfer(USDT, PAYER, SETTLER, "1bc16d674ec80000")] };
    const { impl } = mockFetch({ [DEPOSIT]: wrong, [PAYOUT]: payoutReceipt });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.valid).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/deposit address/);
  });

  it("fails when a transaction reverted", async () => {
    const { impl } = mockFetch({ [DEPOSIT]: depositReceipt, [PAYOUT]: { ...payoutReceipt, status: "0x0" } });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.valid).toBe(false);
    expect(r.payout?.succeeded).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/reverted/);
  });

  it("fails when a transaction is missing", async () => {
    const { impl } = mockFetch({ [DEPOSIT]: depositReceipt });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.valid).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/not found/);
  });

  it("fails the privacy break when the payout came straight from the payer", async () => {
    const direct = { ...payoutReceipt, logs: [transfer(USDC, PAYER, RECIPIENT, "1b949fee3c626fca")] };
    const { impl } = mockFetch({ [DEPOSIT]: depositReceipt, [PAYOUT]: direct });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => checkpoint,
    });
    expect(r.privacyBreakVerified).toBe(false);
    expect(r.valid).toBe(false);
  });

  it("still returns BSC results when the transparency checkpoint is unavailable", async () => {
    const { impl } = mockFetch({ [DEPOSIT]: depositReceipt, [PAYOUT]: payoutReceipt });
    const r = await verifyMainnetSettlement(parseMainnetInput(input), {
      fetchImpl: impl,
      checkpointFetcher: async () => {
        throw new Error("offline");
      },
    });
    expect(r.valid).toBe(true);
    expect(r.transparencyCheckpoint).toBeNull();
  });
});
