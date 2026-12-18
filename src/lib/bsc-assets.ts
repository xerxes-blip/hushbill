export type BscSymbol = "USDT" | "USDC" | "BNB";

export interface BscAsset {
  symbol: BscSymbol;
  name: string;
  assetId: string;
  decimals: number;
  blockchain: "bsc";
  contractAddress?: string;
  fallbackUsdPrice: number;
}

export const BSC_ASSETS: Record<BscSymbol, BscAsset> = {
  USDT: {
    symbol: "USDT",
    name: "Tether USD (BEP-20)",
    assetId: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    decimals: 18,
    blockchain: "bsc",
    contractAddress: "0x55d398326f99059ff775485246999027b3197955",
    fallbackUsdPrice: 1.0,
  },
  USDC: {
    symbol: "USDC",
    name: "USD Coin (BEP-20)",
    assetId: "nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near",
    decimals: 18,
    blockchain: "bsc",
    contractAddress: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d",
    fallbackUsdPrice: 1.0,
  },
  BNB: {
    symbol: "BNB",
    name: "BNB (Native BSC)",
    assetId: "nep141:bnb.omdep.near",
    decimals: 18,
    blockchain: "bsc",
    fallbackUsdPrice: 440.0,
  },
};

export const BSC_ASSET_LIST: BscAsset[] = [
  BSC_ASSETS.USDT,
  BSC_ASSETS.USDC,
  BSC_ASSETS.BNB,
];

export function isBscSymbol(value: string): value is BscSymbol {
  return value === "USDT" || value === "USDC" || value === "BNB";
}

export function isValidEvmAddress(address: string): boolean {
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return false;
  const lower = address.toLowerCase();
  if (
    lower === "0x0000000000000000000000000000000000000000" ||
    lower === "0x000000000000000000000000000000000000dead"
  ) {
    return false;
  }
  return true;
}

export function toAtomicUnits(amountStr: string, decimals = 18): string {
  const cleaned = amountStr.trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error("Amount must be a positive decimal number");
  }
  const [wholePart, fracPart = ""] = cleaned.split(".");
  if (fracPart.length > decimals) {
    throw new Error(`Amount exceeds ${decimals} decimal places`);
  }
  const paddedFrac = fracPart.padEnd(decimals, "0");
  const combined = (wholePart + paddedFrac).replace(/^0+/, "") || "0";
  if (combined === "0") {
    throw new Error("Amount must be greater than zero");
  }
  return combined;
}

export function fromAtomicUnits(atomic: string, decimals = 18, maxFrac = 6): string {
  const digits = atomic.replace(/^0+/, "") || "0";
  const padded = digits.padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals);
  const frac = padded.slice(padded.length - decimals).slice(0, maxFrac).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

export function getDefaultPayerSymbol(invoiceSymbol: BscSymbol): BscSymbol {
  if (invoiceSymbol === "USDT") return "BNB";
  if (invoiceSymbol === "USDC") return "USDT";
  return "USDT";
}
