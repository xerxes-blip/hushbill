"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  FileCheck2,
  KeyRound,
  Lock,
  PlusCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { HushInvoice } from "@/lib/invoices";
import type { BscSymbol } from "@/lib/bsc-assets";

interface CreatedResult {
  invoice: HushInvoice;
  payPath: string;
  shareUrl: string;
  qrDataUrl: string;
}

export function HomeDashboard({ initialInvoices }: { initialInvoices: HushInvoice[] }) {
  const [invoices, setInvoices] = useState<HushInvoice[]>(initialInvoices);
  const [issuerName, setIssuerName] = useState("Acme Protocol Treasury");
  const [reference, setReference] = useState("INV-2026-4475");
  const [recipient, setRecipient] = useState("0x71C7656EC7ab88b098defB751B7401B5f6d8976F");
  const [asset, setAsset] = useState<BscSymbol>("USDT");
  const [amount, setAmount] = useState("1250");
  const [memo, setMemo] = useState("December Contributor Retainer — BNB Chain");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedResult | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issuerName,
          reference,
          recipient,
          asset,
          amount,
          memo,
        }),
      });
      const data = (await res.json()) as CreatedResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not create invoice");
      }
      setCreated(data);
      setInvoices((prev) => [
        data.invoice,
        ...prev.filter((inv) => inv.id !== data.invoice.id),
      ]);
      // Bump suggested reference number for convenience
      const nextNum = 4476 + Math.floor(Math.random() * 500);
      setReference(`INV-2026-${nextNum}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="space-y-8">
      {/* Main Grid: Create Invoice + Judge Demo Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Private Invoice Card */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-[#0B5CFF]" />
                Create Private Invoice
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Issue a BNB Chain invoice with a shareable confidential pay link &amp; QR code.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Issuer / Team Name
                </label>
                <input
                  type="text"
                  required
                  value={issuerName}
                  onChange={(e) => setIssuerName(e.target.value)}
                  placeholder="Atlas Security Labs"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B5CFF] focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Invoice Reference
                </label>
                <input
                  type="text"
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="INV-2026-4475"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Recipient BSC Address (0x...)
              </label>
              <input
                type="text"
                required
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  BSC Settlement Asset
                </label>
                <select
                  value={asset}
                  onChange={(e) => setAsset(e.target.value as BscSymbol)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#0B5CFF] focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/20"
                >
                  <option value="USDT">USDT (BEP-20)</option>
                  <option value="USDC">USDC (BEP-20)</option>
                  <option value="BNB">BNB (Native BSC)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Amount ({asset})
                </label>
                <input
                  type="text"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="1250"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Private Memo (Never leaked on chain)
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="Contributor milestone or invoice description"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B5CFF] focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/20"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B5CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#094AD1] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {submitting ? "Generating Signed Invoice Link…" : "Create Private Invoice & Share Link"}
            </button>
          </form>

          {created && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  <Check className="h-4 w-4" />
                  Invoice {created.invoice.reference} Ready
                </span>
                <Link
                  href={created.payPath}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5CFF] hover:underline"
                >
                  Open Pay Page <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={created.qrDataUrl}
                  alt={`QR code for ${created.invoice.reference}`}
                  className="h-28 w-28 rounded-lg border border-slate-200 bg-white p-1.5 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-2 w-full">
                  <p className="text-xs text-slate-600">
                    Share this signed pay link or QR with your payer. Works statelessly on serverless deployments:
                  </p>
                  <div className="flex items-start gap-2">
                    <textarea
                      readOnly
                      rows={6}
                      value={created.shareUrl}
                      aria-label="Signed invoice pay link"
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 resize-none break-all rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] leading-relaxed font-mono text-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => void copyLink(created.shareUrl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 1-Click Demo Invoices */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[#0B5CFF]" />
                  1-Click Demo Invoices
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Pre-loaded BSC invoices to test live confidential quotes, policy guards, and receipt verification.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {invoices.slice(0, 5).map((inv) => {
                const payHref = `/pay/${inv.shareToken || inv.id}`;
                return (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 hover:border-[#0B5CFF]/40 hover:bg-white transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-[#0B5CFF] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                            {inv.reference}
                          </span>
                          {inv.status === "SETTLED_SAMPLE" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                              <FileCheck2 className="h-3 w-3" />
                              Sample Receipt Ready
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                              Open Invoice
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 mt-1.5">
                          {inv.issuerName}
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                          {inv.memo || "Confidential BSC settlement"}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-bold font-mono text-slate-900">
                          {inv.amount} {inv.asset}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {inv.recipient.slice(0, 6)}…{inv.recipient.slice(-4)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2 flex-wrap">
                      <Link
                        href={payHref}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B5CFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#094AD1] transition-colors"
                      >
                        Pay Confidentially
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/verify?ref=${encodeURIComponent(inv.reference)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                          Verify Receipt
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Architecture / Value Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-9 w-9 rounded-lg bg-blue-50 text-[#0B5CFF] flex items-center justify-center mb-3">
            <Lock className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            NEAR Private Shard Settlement
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Every invoice quote routes through NEAR Confidential Intents (<code className="font-mono text-slate-800">intents.far</code>) on BSC mainnet, shielding treasury execution and internal payroll graphs.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-9 w-9 rounded-lg bg-blue-50 text-[#0B5CFF] flex items-center justify-center mb-3">
            <KeyRound className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Passkey Auto-Payout Guard
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Enforce hard per-invoice USD caps, allowlisted BSC assets, timelocks, and an instant 0-second <code className="font-mono text-slate-800">agent_freeze</code> kill switch via the NEAR Agent API policy model.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Selective-Disclosure Receipts
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Auditors verify <code className="font-mono text-slate-800">INV-2026-4471</code> against the live witnessed transparency log without ever seeing the sender treasury wallet, agent ID, or total balance.
          </p>
        </div>
      </section>
    </div>
  );
}
