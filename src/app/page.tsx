import Link from "next/link";
import { ArrowRight, CheckCircle2, Shield } from "lucide-react";
import { listAllInvoices } from "@/lib/invoices";
import { MainnetStatusBar } from "@/components/MainnetStatusBar";
import { HomeDashboard } from "@/components/HomeDashboard";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const invoices = listAllInvoices();

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#0B5CFF]">
              <Shield className="h-3.5 w-3.5" />
              BNB Chain Privacy Hackathon · Confidential Payments
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Private BNB Chain Invoicing &amp; Payouts with Auditor-Verifiable Receipts
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Issue BSC invoices in USDT, USDC, or BNB, settle confidentially through{" "}
              <span className="font-semibold text-slate-900">NEAR Confidential Intents</span>, and hand
              accountants or clients a cryptographic proof of payment—without exposing your treasury
              wallet or payroll balance.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
            <Link
              href="/pay/INV-2026-4471"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B5CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#094AD1] transition-colors"
            >
              Try Live Demo Pay
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/verify?ref=INV-2026-4471"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100/70 transition-colors"
            >
              <CheckCircle2 className="h-4 w-4" />
              Verify Sample Receipt
            </Link>
          </div>
        </div>
      </section>

      {/* Live Mainnet Status Bar */}
      <MainnetStatusBar />

      {/* Interactive Dashboard */}
      <HomeDashboard initialInvoices={invoices} />
    </div>
  );
}
