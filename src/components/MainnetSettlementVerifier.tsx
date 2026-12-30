"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { LIVE_MAINNET_SETTLEMENT } from "@/lib/mainnet-verify";
import type { MainnetVerificationResult, LegSummary } from "@/lib/mainnet-verify";

type FormState = {
  invoiceId: string;
  correlationId: string;
  expectedDepositAddress: string;
  expectedRecipient: string;
  depositTxHash: string;
  payoutTxHash: string;
};

const PRESET: FormState = { ...LIVE_MAINNET_SETTLEMENT };

function short(a: string | null | undefined) {
  if (!a) return "—";
  return a.length > 16 ? a.slice(0, 10) + "…" + a.slice(-6) : a;
}

function LegCard({ title, leg, tone }: { title: string; leg: LegSummary | null; tone: "deposit" | "payout" }) {
  const m = leg?.matchedTransfer;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{title}</span>
        {leg && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
              leg.succeeded ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {leg.succeeded ? "Success (0x1)" : leg.found ? "Reverted" : "Not found"}
          </span>
        )}
      </div>
      <div className="text-lg font-bold font-mono text-slate-900">
        {m ? `${m.amount} ${m.symbol}` : "No matching transfer"}
      </div>
      <dl className="text-xs space-y-1">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 shrink-0">From</dt>
          <dd className="font-mono text-slate-800 break-all text-right" title={m?.from}>{m?.from ?? "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 shrink-0">To</dt>
          <dd className="font-mono text-slate-800 break-all text-right" title={m?.to}>{m?.to ?? "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 shrink-0">Block</dt>
          <dd className="font-mono text-slate-800">{leg?.blockNumber?.toLocaleString() ?? "—"}</dd>
        </div>
      </dl>
      {leg && (
        <a
          href={leg.bscScanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5CFF] hover:underline break-all"
        >
          {tone === "deposit" ? "View deposit on BscScan" : "View payout on BscScan"}
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      )}
    </div>
  );
}

export function MainnetSettlementVerifier() {
  const [form, setForm] = useState<FormState>(PRESET);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<MainnetVerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function verify(payload: FormState = form) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/verify-mainnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as MainnetVerificationResult & { error?: string };
      if (!res.ok && !data.checks) {
        setResult(null);
        throw new Error(data.error || "Verification request failed");
      }
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  function downloadJson() {
    if (!result) return;
    const bundle = {
      type: "HushBill Auditor Receipt",
      version: 1,
      invoiceId: result.invoiceId,
      correlationId: result.correlationId,
      network: result.network,
      chainId: result.chainId,
      valid: result.valid,
      privacyBreakVerified: result.privacyBreakVerified,
      verifiedAt: result.verifiedAt,
      rpcUsed: result.rpcUsed,
      expected: {
        depositAddress: form.expectedDepositAddress,
        recipient: form.expectedRecipient,
      },
      deposit: result.deposit && {
        txHash: result.deposit.txHash,
        bscScanUrl: result.deposit.bscScanUrl,
        blockNumber: result.deposit.blockNumber,
        status: result.deposit.status,
        transfer: result.deposit.matchedTransfer,
      },
      payout: result.payout && {
        txHash: result.payout.txHash,
        bscScanUrl: result.payout.bscScanUrl,
        blockNumber: result.payout.blockNumber,
        status: result.payout.status,
        transfer: result.payout.matchedTransfer,
      },
      privacyBreak: result.privacyBreak,
      checks: result.checks,
      reasons: result.reasons,
      transparencyCheckpoint: result.transparencyCheckpoint,
      disclosure:
        "BSC origin deposits and destination payouts are public. NEAR Intents ToS §7.1: timing and amount correlation between them may still be possible.",
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hushbill-auditor-receipt-${result.invoiceId || "mainnet"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const fields: { key: keyof FormState; label: string }[] = [
    { key: "invoiceId", label: "Invoice ID" },
    { key: "correlationId", label: "1Click Correlation ID" },
    { key: "expectedDepositAddress", label: "Deposit Address" },
    { key: "expectedRecipient", label: "Recipient" },
    { key: "depositTxHash", label: "Deposit Tx" },
    { key: "payoutTxHash", label: "Payout Tx" },
  ];

  const cp = result?.transparencyCheckpoint;

  return (
    <section
      id="live-mainnet"
      className="rounded-2xl border border-blue-200 bg-white shadow-xs overflow-hidden"
      aria-labelledby="live-mainnet-title"
    >
      <div className="bg-gradient-to-r from-blue-50 to-white border-b border-blue-100 px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0B5CFF] mb-1.5">
            <Zap className="h-3 w-3" />
            Live BSC Mainnet · NEAR Intents
          </div>
          <h2 id="live-mainnet-title" className="text-lg sm:text-xl font-bold text-slate-900">
            Verify Live Mainnet Settlement (HB-2026-LIVE-01)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
            Checks the real deposit and payout transactions directly on BSC mainnet and reads the live NEAR witnessed
            transparency log checkpoint. Edit any field to verify another settlement.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm(PRESET);
            void verify(PRESET);
          }}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B5CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#094AD1] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          <ShieldCheck className="h-4 w-4" />
          {loading ? "Verifying on BSC…" : "Verify HB-2026-LIVE-01"}
        </button>
      </div>

      <div className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 no-print">
          {fields.map((f) => (
            <div key={f.key} className="min-w-0">
              <label htmlFor={`mn-${f.key}`} className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                {f.label}
              </label>
              <input
                id={`mn-${f.key}`}
                type="text"
                spellCheck={false}
                value={form[f.key]}
                onChange={set(f.key)}
                className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => void verify()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B5CFF]" />
            {loading ? "Checking…" : "Verify Entered Transactions"}
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(PRESET);
              setResult(null);
              setError(null);
            }}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer px-2"
          >
            Reset to HB-2026-LIVE-01
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 break-words">{error}</div>
        )}

        {result && (
          <div id="auditor-receipt" className="rounded-xl border border-slate-200 overflow-hidden">
            <div
              className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b ${
                result.valid ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {result.valid ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="h-6 w-6 text-red-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {result.valid ? "Live Mainnet Settlement Verified" : "Mainnet Settlement Not Verified"}
                    </h3>
                    <span
                      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                        result.valid ? "bg-emerald-100 border-emerald-300 text-emerald-800" : "bg-red-100 border-red-300 text-red-800"
                      }`}
                    >
                      valid: {String(result.valid)}
                    </span>
                    <span
                      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                        result.privacyBreakVerified
                          ? "bg-emerald-100 border-emerald-300 text-emerald-800"
                          : "bg-red-100 border-red-300 text-red-800"
                      }`}
                    >
                      privacyBreakVerified: {String(result.privacyBreakVerified)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 break-words">
                    {result.invoiceId ? `Invoice ${result.invoiceId} · ` : ""}
                    {result.correlationId ? `1Click correlation ${result.correlationId} · ` : ""}
                    {result.network}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 no-print">
                <button
                  type="button"
                  onClick={downloadJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Verified Receipt (.json)
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF Receipt
                </button>
              </div>
            </div>

            <div className="hidden print:block px-5 pt-4 text-xs text-slate-600">
              HushBill Auditor Receipt · verified {result.verifiedAt}
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <LegCard title="Origin Deposit (BSC)" leg={result.deposit} tone="deposit" />
                <LegCard title="Confidential Payout (BSC)" leg={result.payout} tone="payout" />
              </div>

              {result.reasons.length > 0 && (
                <ul className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 space-y-1 list-disc pl-6">
                  {result.reasons.map((r, i) => (
                    <li key={i} className="break-words">{r}</li>
                  ))}
                </ul>
              )}

              <div className="space-y-2">
                {result.checks.map((c) => (
                  <div key={c.id} className="flex items-start gap-2 text-xs">
                    {c.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 break-words">
                      <span className="font-semibold text-slate-900">{c.name}: </span>
                      <span className="text-slate-600 break-all">{c.detail}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                <div className="flex justify-between gap-3 min-w-0">
                  <span className="text-slate-500">Transparency origin</span>
                  <span className="font-mono text-slate-800 break-all text-right">{cp?.origin ?? "unavailable"}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Tree size</span>
                  <span className="font-mono font-semibold text-[#0B5CFF]">{cp ? "#" + cp.treeSize.toLocaleString() : "—"}</span>
                </div>
                <div className="flex justify-between gap-3 min-w-0">
                  <span className="text-slate-500 shrink-0">Root hash</span>
                  <span className="font-mono text-slate-800 break-all text-right">{cp?.rootHash ? short(cp.rootHash) : "—"}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Witnessed</span>
                  <span className="font-mono text-slate-800">{cp ? (cp.witnessed ? "yes" : "no") : "—"}</span>
                </div>
                <div className="flex justify-between gap-3 min-w-0 sm:col-span-2">
                  <span className="text-slate-500 shrink-0">RPC</span>
                  <span className="font-mono text-slate-800 break-all text-right">{result.rpcUsed ?? "—"}</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Privacy note: BSC deposit and payout transactions are public. This check confirms the payout came from a
                separate settlement address, but NEAR Intents ToS §7.1 notes that timing and amount correlation can remain.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
