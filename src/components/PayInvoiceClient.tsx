"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Wallet,
} from "lucide-react";
import type { HushInvoice } from "@/lib/invoices";
import { BSC_ASSETS, getDefaultPayerSymbol, isValidEvmAddress, type BscSymbol } from "@/lib/bsc-assets";
import { suggestInputAmount } from "@/lib/quote-amounts";
import type { ConfidentialQuoteResult } from "@/lib/near-intents";
import {
  DEFAULT_AUTO_PAYOUT_POLICY,
  evaluatePayoutPolicy,
  type AutoPayoutPolicy,
} from "@/lib/policy";

interface SettlementResponse {
  settlement: ConfidentialQuoteResult;
  reference: string;
  depositQrDataUrl: string | null;
  statusEndpoint: string | null;
}

export function PayInvoiceClient({
  invoice,
  shareUrl,
  invoiceQrDataUrl,
}: {
  invoice: HushInvoice;
  shareUrl: string;
  invoiceQrDataUrl: string;
}) {
  const [activeTab, setActiveTab] = useState<"settle" | "policy">("settle");

  const [payerAsset, setPayerAsset] = useState<BscSymbol>(() =>
    getDefaultPayerSymbol(invoice.asset)
  );
  const [confidentiality, setConfidentiality] = useState<"basic" | "advanced">("basic");
  const [refundTo, setRefundTo] = useState("");

  const suggestedFor = (payer: BscSymbol) =>
    suggestInputAmount(
      { amount: invoice.amount, asset: invoice.asset },
      payer === invoice.asset ? getDefaultPayerSymbol(invoice.asset) : payer
    );

  const suggestedInputAmount = useMemo(
    () => suggestedFor(payerAsset),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoice.amount, invoice.asset, payerAsset]
  );

  const [payAmount, setPayAmount] = useState(suggestedInputAmount);

  const [quote, setQuote] = useState<ConfidentialQuoteResult | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [settling, setSettling] = useState(false);
  const [settlement, setSettlement] = useState<SettlementResponse | null>(null);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [policy, setPolicy] = useState<AutoPayoutPolicy>(DEFAULT_AUTO_PAYOUT_POLICY);

  const estimatedInvoiceUsd = useMemo(() => {
    if (quote && Number(quote.amountOutUsd) > 0) return Number(quote.amountOutUsd);
    return (Number(invoice.amount) || 0) * BSC_ASSETS[invoice.asset].fallbackUsdPrice;
  }, [quote, invoice.amount, invoice.asset]);

  const policyEval = useMemo(
    () =>
      evaluatePayoutPolicy(
        policy,
        {
          asset: invoice.asset,
          amount: invoice.amount,
          recipient: invoice.recipient,
          reference: invoice.reference,
        },
        estimatedInvoiceUsd
      ),
    [policy, invoice, estimatedInvoiceUsd]
  );

  async function fetchLiveQuote(override?: {
    origin?: BscSymbol;
    amt?: string;
    mode?: "basic" | "advanced";
  }) {
    const originSymbol = override?.origin ?? payerAsset;
    const amount = override?.amt ?? payAmount;
    const mode = override?.mode ?? confidentiality;
    const refundForQuote = isValidEvmAddress(refundTo.trim()) ? refundTo.trim() : invoice.recipient;

    const effectiveOrigin: BscSymbol =
      originSymbol === invoice.asset ? getDefaultPayerSymbol(invoice.asset) : originSymbol;

    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originSymbol: effectiveOrigin,
          destinationSymbol: invoice.asset,
          amount,
          recipient: invoice.recipient,
          refundTo: refundForQuote,
          confidentiality: mode,
        }),
      });
      const data = (await res.json()) as { quote?: ConfidentialQuoteResult; error?: string };
      if (!res.ok || !data.quote) {
        throw new Error(data.error || "Quote request failed");
      }
      setQuote(data.quote);
    } catch (e) {
      setQuoteError(e instanceof Error ? e.message : "Failed to fetch live quote");
    } finally {
      setQuoteLoading(false);
    }
  }

  // When the payer asset or confidentiality mode changes, quote with the NEW suggested
  // amount for that asset (never the previous asset's amount).
  useEffect(() => {
    const nextAmount = suggestedFor(payerAsset);
    setPayAmount(nextAmount);
    void fetchLiveQuote({ origin: payerAsset, amt: nextAmount, mode: confidentiality });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payerAsset, confidentiality]);

  async function handleLiveSettle() {
    const refund = refundTo.trim();
    // Any new attempt clears the previous deposit panel so a stale address is never shown.
    setSettlement(null);
    setSettleError(null);
    if (!refund) {
      setSettleError("Enter your BSC refund wallet (0x…) — used only if the deposit expires or fails.");
      return;
    }
    if (!isValidEvmAddress(refund)) {
      setSettleError("Refund address must be a valid BSC 0x wallet address that you control.");
      return;
    }
    setSettling(true);
    try {
      const effectiveOrigin: BscSymbol =
        payerAsset === invoice.asset ? getDefaultPayerSymbol(invoice.asset) : payerAsset;

      const res = await fetch("/api/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originSymbol: effectiveOrigin,
          destinationSymbol: invoice.asset,
          amount: payAmount,
          recipient: invoice.recipient,
          refundTo: refund,
          confidentiality,
          reference: invoice.reference,
        }),
      });
      const data = (await res.json()) as SettlementResponse & { error?: string };
      if (!res.ok || !data.settlement) {
        throw new Error(data.error || "Settlement initialization failed");
      }
      setSettlement(data);
    } catch (e) {
      setSettlement(null);
      setSettleError(e instanceof Error ? e.message : "Settlement error");
    } finally {
      setSettling(false);
    }
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore
    }
  }

  function toggleAllowedAsset(sym: BscSymbol) {
    setPolicy((prev) => {
      const exists = prev.allowedAssets.includes(sym);
      const next = exists
        ? prev.allowedAssets.filter((a) => a !== sym)
        : [...prev.allowedAssets, sym];
      return { ...prev, allowedAssets: next };
    });
  }

  const payerOptions = (["BNB", "USDT", "USDC"] as BscSymbol[]).filter(
    (s) => s !== invoice.asset
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Invoices
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={`/verify?ref=${encodeURIComponent(invoice.reference)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100/70"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Verify Receipt for {invoice.reference}
          </Link>
        </div>
      </div>

      {/* Invoice Summary Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-semibold text-[#0B5CFF] bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-md">
                {invoice.reference}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                <Lock className="h-3 w-3" />
                NEAR Confidential Intents · BSC Mainnet
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              {invoice.issuerName}
            </h1>
            <p className="text-sm text-slate-600">
              {invoice.memo || "Private BNB Chain invoice settlement"}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
              <div>
                <span className="font-semibold text-slate-700">Recipient (BSC): </span>
                <span className="font-mono text-slate-800">{invoice.recipient}</span>
              </div>
              <button
                type="button"
                onClick={() => void copyValue("share", shareUrl)}
                className="inline-flex items-center gap-1 text-[#0B5CFF] font-medium hover:underline cursor-pointer"
              >
                {copiedField === "share" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedField === "share" ? "Pay Link Copied" : "Copy Share Link"}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 border-t md:border-t-0 pt-4 md:pt-0 border-slate-100">
            <div className="text-left md:text-right">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Invoice Amount
              </div>
              <div className="text-3xl font-bold font-mono text-slate-900">
                {invoice.amount} {invoice.asset}
              </div>
              <div className="text-xs text-slate-500">
                ≈ ${estimatedInvoiceUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })} USD
              </div>
            </div>
            <img
              src={invoiceQrDataUrl}
              alt={`Invoice QR for ${invoice.reference}`}
              className="h-20 w-20 rounded-lg border border-slate-200 bg-white p-1 hidden sm:block"
            />
          </div>
        </div>
      </section>

      {/* Main Split: Live Confidential Quote + Settlement / Policy Tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Quote Engine */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Live Confidential Quote
              </h2>
              <p className="text-xs text-slate-500">
                Server-side 1Click mainnet quote via <code className="font-mono">intents.far</code>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchLiveQuote()}
              disabled={quoteLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${quoteLoading ? "animate-spin" : ""}`} />
              Re-quote
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Pay With (BSC)
              </label>
              <select
                value={payerAsset}
                onChange={(e) => setPayerAsset(e.target.value as BscSymbol)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
              >
                {payerOptions.map((sym) => (
                  <option key={sym} value={sym}>
                    {sym} (BSC)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Confidentiality Mode
              </label>
              <select
                value={confidentiality}
                onChange={(e) =>
                  setConfidentiality(e.target.value as "basic" | "advanced")
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
              >
                <option value="basic">basic (Private Shard)</option>
                <option value="advanced">advanced (Enhanced)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              Input Amount ({payerAsset})
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void fetchLiveQuote()}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Update
              </button>
            </div>
          </div>

          {quoteLoading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 flex items-center gap-2">
              <RefreshCw className="h-4 w-4 animate-spin text-[#0B5CFF]" />
              Fetching live signed confidential quote from 1Click mainnet…
            </div>
          ) : quoteError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              {quoteError}
            </div>
          ) : quote ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="font-semibold text-slate-700">Settlement Route</span>
                <span className="font-mono font-semibold text-[#0B5CFF]">
                  {quote.settlementLayer}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">You Send</span>
                <span className="font-mono font-semibold text-slate-900">
                  {quote.amountInFormatted} {quote.originSymbol} (${Number(quote.amountInUsd).toFixed(2)})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Recipient Receives</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {Number(quote.amountOutFormatted).toFixed(4)} {quote.destinationSymbol} ($
                  {Number(quote.amountOutUsd).toFixed(2)})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Estimated Settlement</span>
                <span className="inline-flex items-center gap-1 font-mono text-slate-800">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />~{quote.timeEstimateSeconds}s
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Withdraw / Refund Fee</span>
                <span className="font-mono text-slate-700">
                  {quote.withdrawFeeFormatted} {quote.destinationSymbol} / {quote.refundFeeFormatted}{" "}
                  {quote.originSymbol}
                </span>
              </div>
              <p className="pt-2 border-t border-slate-200 text-[11px] leading-relaxed text-slate-500">
                Exact-input quote: you send exactly the input amount, and the recipient receives the quoted net output after swap and withdraw fees. Adjust the input if the output is slightly below the invoice amount.
              </p>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>1Click Correlation ID</span>
                <span className="font-mono text-slate-700">
                  {quote.correlationId.slice(0, 18)}…
                </span>
              </div>
            </div>
          ) : null}

          {/* Honest Privacy-Scope Disclosure (NEAR ToS §7.1) */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              Honest Privacy-Scope Disclosure (NEAR ToS §7.1)
            </div>
            <p className="leading-relaxed text-amber-900/90">
              In foreign-to-foreign mode (<code className="font-mono">confidentiality: &quot;{confidentiality}&quot;</code>), the swap settles privately on the NEAR private shard, while the BSC origin deposit and destination payout remain public chain transactions that can carry timing/amount correlation. For full treasury &amp; payroll unlinkability, settle directly from an embedded{" "}
              <span className="font-semibold">Confidential Intents</span> balance via the Agent API.
            </p>
          </div>
        </div>

        {/* Right: Settlement + Passkey Policy Tabs */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setActiveTab("settle")}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "settle"
                  ? "border-[#0B5CFF] text-[#0B5CFF] bg-white"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Wallet className="h-4 w-4" />
              Confidential Settlement
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("policy")}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "policy"
                  ? "border-[#0B5CFF] text-[#0B5CFF] bg-white"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Passkey Auto-Payout Policy Guard
            </button>
          </div>

          {activeTab === "settle" ? (
            <div className="p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Live BSC Mainnet Confidential Deposit
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calls <code className="font-mono">POST /v0/quote</code> with{" "}
                  <code className="font-mono">dry: false</code> to generate a real 1Click confidential
                  deposit address on BNB Smart Chain.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Your Refund BSC Address (if the deposit expires)
                </label>
                <input
                  type="text"
                  value={refundTo}
                  onChange={(e) => setRefundTo(e.target.value)}
                  placeholder="0x... (your BSC refund wallet)"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
                />
              </div>

              {!policyEval.allowed && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Policy Guard Warning:</span> Current Passkey Auto-Payout policy blocks this invoice ({policyEval.reasons[0]}). Adjust policy or unfreeze in the Policy Guard tab.
                  </div>
                </div>
              )}

              {settleError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
                  {settleError}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleLiveSettle()}
                disabled={settling || !policyEval.allowed}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B5CFF] px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#094AD1] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                {settling
                  ? "Generating Live Confidential Deposit Address…"
                  : `Generate Live Confidential Deposit (${payAmount} ${payerAsset} → ${invoice.asset})`}
              </button>

              {settlement && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      Live Mainnet Deposit Address Generated
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700">
                      HTTP {settlement.settlement.httpStatus} · ~{settlement.settlement.timeEstimateSeconds}s
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {settlement.depositQrDataUrl && (
                      <img
                        src={settlement.depositQrDataUrl}
                        alt="Confidential deposit QR"
                        className="h-32 w-32 rounded-lg border border-slate-200 bg-white p-1.5 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-2.5 w-full text-xs">
                      <div>
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          Send Exactly ({settlement.settlement.originSymbol} on BSC)
                        </div>
                        <div className="font-mono text-base font-bold text-slate-900">
                          {settlement.settlement.amountInFormatted}{" "}
                          {settlement.settlement.originSymbol}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          1Click Confidential Deposit Address
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <code className="flex-1 truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800">
                            {settlement.settlement.depositAddress || "Unavailable"}
                          </code>
                          {settlement.settlement.depositAddress && (
                            <button
                              type="button"
                              onClick={() =>
                                void copyValue(
                                  "deposit",
                                  settlement.settlement.depositAddress || ""
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                            >
                              {copiedField === "deposit" ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copiedField === "deposit" ? "Copied" : "Copy"}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
                        <span>Quote Deadline</span>
                        <span className="font-mono">
                          {settlement.settlement.deadline
                            ? new Date(settlement.settlement.deadline).toLocaleTimeString()
                            : "30m"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between gap-2 flex-wrap text-xs">
                    <span className="text-emerald-900">
                      After settlement, verify the selective-disclosure receipt on the public log:
                    </span>
                    <Link
                      href={`/verify?ref=${encodeURIComponent(invoice.reference)}`}
                      className="font-semibold text-[#0B5CFF] hover:underline"
                    >
                      Open Receipt Verifier →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    NEAR Agent API — Passkey Auto-Payout Policy
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Owner-signed WebAuthn passkey guardrails for recurring confidential payroll &amp; vendor invoices.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPolicy((prev) => ({ ...prev, frozen: !prev.frozen }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    policy.frozen
                      ? "bg-red-600 text-white hover:bg-red-700"
                      : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                  }`}
                >
                  <Snowflake className="h-3.5 w-3.5" />
                  {policy.frozen ? "AGENT FROZEN (Click to Unfreeze)" : "Emergency agent_freeze (0s)"}
                </button>
              </div>

              <div
                className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                  policyEval.allowed
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-red-200 bg-red-50 text-red-900"
                }`}
              >
                {policyEval.allowed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold">
                    {policyEval.allowed
                      ? `PASS — Invoice ${invoice.reference} ($${policyEval.estimatedUsd.toFixed(2)}) complies with passkey policy`
                      : `BLOCKED — Policy prevents automated settlement of ${invoice.reference}`}
                  </div>
                  {policyEval.allowed && policyEval.requiresTimelock && (
                    <div className="text-emerald-800">
                      Timelock active: payout ≥ $1,000 queues for {policyEval.timelockSeconds}s before confidential dispatch.
                    </div>
                  )}
                  {!policyEval.allowed &&
                    policyEval.reasons.map((r) => (
                      <div key={r} className="text-red-800">
                        • {r}
                      </div>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Per-Invoice Cap (USD)
                  </label>
                  <input
                    type="number"
                    min={10}
                    step={100}
                    value={policy.perInvoiceUsdCap}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        perInvoiceUsdCap: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Rolling 24h Cap (USD)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={500}
                    value={policy.dailyUsdCap}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        dailyUsdCap: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Timelock (Seconds)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={60}
                    value={policy.timelockSeconds}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        timelockSeconds: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                  Allowlisted BSC Assets
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["USDT", "USDC", "BNB"] as BscSymbol[]).map((sym) => {
                    const active = policy.allowedAssets.includes(sym);
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => toggleAllowedAsset(sym)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "border-[#0B5CFF] bg-blue-50 text-[#0B5CFF]"
                            : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                        }`}
                      >
                        {active ? "✓ " : ""}{sym} (BSC)
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                  <span>NEAR Agent API Policy Payload</span>
                  <span className="font-mono normal-case text-slate-400">
                    Ordinary change cooldown: 10m · Freeze: 0s
                  </span>
                </div>
                <pre className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-3.5 text-[11px] font-mono overflow-x-auto max-h-60">
                  {JSON.stringify(policyEval.agentApiPolicyPayload, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
