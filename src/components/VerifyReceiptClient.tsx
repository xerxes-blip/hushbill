"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { TransparencyCheckpoint } from "@/lib/near-intents";
import type { ReceiptVerificationResult } from "@/lib/receipts";

interface SampleItem {
  id: string;
  label: string;
  reference: string;
  humanAmount: string;
  assetSymbol: string;
  receipt: unknown;
}

export function VerifyReceiptClient({
  initialCheckpoint,
  samples,
}: {
  initialCheckpoint: TransparencyCheckpoint;
  samples: SampleItem[];
}) {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get("ref") || "";

  const [inputMode, setInputMode] = useState<"reference" | "json">("reference");
  const [referenceInput, setReferenceInput] = useState(initialRef || "INV-2026-4471");
  const [expectedRef, setExpectedRef] = useState(initialRef || "");
  const [jsonInput, setJsonInput] = useState(
    samples[0] ? JSON.stringify(samples[0].receipt, null, 2) : ""
  );

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReceiptVerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runVerification(opts?: {
    mode?: "reference" | "json";
    ref?: string;
    jsonText?: string;
    expRef?: string;
  }) {
    const mode = opts?.mode ?? inputMode;
    const refVal = opts?.ref ?? referenceInput;
    const jsonVal = opts?.jsonText ?? jsonInput;
    const expVal = opts?.expRef ?? expectedRef;

    setLoading(true);
    setError(null);
    try {
      const payload =
        mode === "json"
          ? { receiptJson: jsonVal, expectedReference: expVal }
          : { reference: refVal, expectedReference: expVal };

      const res = await fetch("/api/verify-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as ReceiptVerificationResult & { error?: string };
      if (!res.ok && !data.checks) {
        throw new Error(data.error || "Verification request failed");
      }
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to verify receipt");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialRef) {
      setReferenceInput(initialRef);
      setExpectedRef(initialRef);
      void runVerification({ mode: "reference", ref: initialRef, expRef: initialRef });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRef]);

  function loadSample(sample: SampleItem) {
    setReferenceInput(sample.reference);
    setExpectedRef(sample.reference);
    setJsonInput(JSON.stringify(sample.receipt, null, 2));
    void runVerification({
      mode: "reference",
      ref: sample.reference,
      expRef: sample.reference,
    });
  }

  function downloadAuditReport() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hushbill-audit-${result.provedFields?.reference || "receipt"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const checkpoint = result?.checkpoint || initialCheckpoint;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero-API-Key Public Transparency Log Verification
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Auditor-Verifiable Receipt Verifier
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Verify that a confidential BNB Chain invoice was settled against the live witnessed
              NEAR Agent API transparency log (<code className="font-mono text-slate-800">log.agentsonintents.com</code>) — proving payment terms while keeping the sender&apos;s treasury wallet, agent ID, and total balance cryptographically hidden.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1 shrink-0 min-w-[260px]">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live Witnessed Checkpoint
            </div>
            <div className="flex justify-between gap-4 text-slate-600">
              <span>Origin</span>
              <span className="font-mono text-slate-800">{checkpoint.origin}</span>
            </div>
            <div className="flex justify-between gap-4 text-slate-600">
              <span>Tree Size</span>
              <span className="font-mono font-semibold text-[#0B5CFF]">
                #{checkpoint.treeSize.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between gap-4 text-slate-600">
              <span>Witness Key</span>
              <span className="font-mono text-slate-700">
                {checkpoint.witnessKey.slice(0, 10)}…{checkpoint.witnessKey.slice(-6)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setInputMode("reference")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                inputMode === "reference"
                  ? "bg-white text-[#0B5CFF] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              Lookup by Invoice Reference
            </button>
            <button
              type="button"
              onClick={() => setInputMode("json")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                inputMode === "json"
                  ? "bg-white text-[#0B5CFF] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileJson className="h-3.5 w-3.5" />
              Paste Agent API Receipt JSON
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[#0B5CFF]" />
              Verified Samples (Demo Mode):
            </span>
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => loadSample(s)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono font-medium text-slate-700 hover:border-[#0B5CFF] hover:text-[#0B5CFF] transition-colors cursor-pointer"
              >
                {s.reference} ({s.humanAmount})
              </button>
            ))}
          </div>
        </div>

        {inputMode === "reference" ? (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Invoice Reference or Correlation ID
              </label>
              <input
                type="text"
                value={referenceInput}
                onChange={(e) => setReferenceInput(e.target.value)}
                placeholder="INV-2026-4471"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Expected Reference (Optional)
              </label>
              <input
                type="text"
                value={expectedRef}
                onChange={(e) => setExpectedRef(e.target.value)}
                placeholder="INV-2026-4471"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0B5CFF] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button
                type="button"
                onClick={() => void runVerification()}
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B5CFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094AD1] transition-colors cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Checking…" : "Verify"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              rows={9}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='{ "version": 1, "origin": "api.agentsonintents.com/log", "leaf_index": 16842, ... }'
              className="w-full rounded-xl border border-slate-300 bg-slate-950 text-slate-100 p-3.5 text-xs font-mono focus:border-[#0B5CFF] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={expectedRef}
                onChange={(e) => setExpectedRef(e.target.value)}
                placeholder="Optional: assert expected invoice reference (e.g. INV-2026-4471)"
                className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
              />
              <button
                type="button"
                onClick={() => void runVerification()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B5CFF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#094AD1] transition-colors cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Verifying Proof…" : "Verify Receipt JSON"}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
            {error}
          </div>
        )}
      </section>

      {result && (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div
            className={`px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b ${
              result.verified
                ? "bg-emerald-50 border-emerald-200"
                : "bg-red-50 border-red-200"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {result.verified ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              ) : (
                <ShieldAlert className="h-6 w-6 text-red-600 shrink-0" />
              )}
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900">
                    {result.verified
                      ? "Selective-Disclosure Receipt Verified"
                      : "Receipt Verification Failed"}
                  </h2>
                  <span
                    className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                      result.verified
                        ? "bg-emerald-100 border-emerald-300 text-emerald-800"
                        : "bg-red-100 border-red-300 text-red-800"
                    }`}
                  >
                    {result.statusLabel}
                  </span>
                  {result.mode === "SAMPLE_DEMO" && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50 text-[#0B5CFF]">
                      Sample Receipt (Demo Mode) · SHA-256 Commitment Checked
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Checked against live checkpoint root{" "}
                  <code className="font-mono text-slate-800">
                    {result.checkpoint.rootHash.slice(0, 22)}…
                  </code>{" "}
                  (Tree #{result.checkpoint.treeSize.toLocaleString()})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={downloadAuditReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit JSON
            </button>
          </div>

          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <Eye className="h-4 w-4" />
                Proved to Auditor (Public Transparency Log)
              </div>

              {result.provedFields ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 divide-y divide-slate-200 text-xs">
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Invoice Reference</span>
                    <span className="font-mono font-bold text-slate-900">
                      {result.provedFields.reference}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Settled Asset &amp; Amount</span>
                    <span className="font-mono font-bold text-emerald-700">
                      {result.provedFields.amountFormatted} ({result.provedFields.chain})
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Recipient Address</span>
                    <span className="font-mono text-slate-900 break-all text-right">
                      {result.provedFields.recipient}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Confidential Route</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {result.provedFields.confidential ? "true (NEAR Private Shard)" : "false"}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Settlement Identifier</span>
                    <span className="font-mono text-slate-800 break-all text-right">
                      {result.provedFields.settlementId}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Log Leaf Index &amp; Settled At</span>
                    <span className="font-mono text-slate-800">
                      Leaf #{result.provedFields.leafIndex.toLocaleString()} ·{" "}
                      {result.provedFields.settledAt}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500">Correlation ID (Accept Once)</span>
                    <span className="font-mono text-slate-700">
                      {result.provedFields.correlationId}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  No valid receipt terms could be extracted.
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Cryptographic &amp; Log Checks
                </div>
                <div className="space-y-1.5">
                  {result.checks.map((c) => (
                    <div
                      key={c.name}
                      className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {c.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 break-all">
                        <span className="font-semibold text-slate-900">{c.name}: </span>
                        <span className="text-slate-600 break-all">{c.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <EyeOff className="h-4 w-4 text-[#0B5CFF]" />
                Cryptographically Hidden by Protocol
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4 space-y-2.5">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Per the NEAR Agent API Receipts specification, the following sensitive treasury
                  attributes are deliberately omitted from every receipt and cannot be linked by the
                  recipient or auditor:
                </p>
                <ul className="space-y-2 pt-1">
                  {result.hiddenFields.map((field) => (
                    <li
                      key={field}
                      className="flex items-center gap-2 text-xs font-mono text-slate-200 bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2"
                    >
                      <Lock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span>{field}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
