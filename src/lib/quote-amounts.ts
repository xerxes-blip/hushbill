import { BSC_ASSETS, type BscSymbol } from "./bsc-assets";

/** Suggested payer input amount so the quoted output roughly covers the invoice value. */
export function suggestInputAmount(
  invoice: { amount: string; asset: BscSymbol },
  payerAsset: BscSymbol
): string {
  const invNum = Number(invoice.amount) || 1;
  const invUsd = invNum * BSC_ASSETS[invoice.asset].fallbackUsdPrice;
  const payerPrice = BSC_ASSETS[payerAsset].fallbackUsdPrice;
  const raw = invUsd / payerPrice;
  if (payerAsset === "BNB") return Math.max(0.01, Number(raw.toFixed(4))).toString();
  return Math.max(1, Number(raw.toFixed(2))).toString();
}
