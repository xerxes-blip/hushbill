import { Eye, EyeOff, FileSearch, ShieldCheck } from "lucide-react";

const ROWS: { item: string; visibility: "Private" | "Public" | "Auditor"; detail: string }[] = [
  { item: "Sender treasury wallet & balance", visibility: "Private", detail: "Never shown on receipts; the payout leaves from a NEAR settlement address, not the treasury." },
  { item: "Payer-to-recipient link", visibility: "Private", detail: "The swap itself executes on the NEAR private shard (intents.far)." },
  { item: "Invoice memo & metadata", visibility: "Private", detail: "Kept off-chain inside the HMAC-signed hb_ invoice token; never written to BSC." },
  { item: "Policy guard rules", visibility: "Private", detail: "Spending caps, allowlists, timelocks and freeze state are enforced server-side." },
  { item: "Origin deposit transaction", visibility: "Public", detail: "Payer sends USDT/USDC/BNB to a one-time NEAR Intents deposit address on BSC." },
  { item: "Destination payout transaction", visibility: "Public", detail: "Recipient receives funds from a separate NEAR settlement address on BSC." },
  { item: "Invoice amount, asset & recipient", visibility: "Auditor", detail: "Proved by the receipt and the onchain payout without revealing the treasury." },
  { item: "Settlement success & privacy break", visibility: "Auditor", detail: "Both BSC receipts succeeded, and the payout sender differs from the depositor." },
];

function Badge({ v }: { v: "Private" | "Public" | "Auditor" }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${tone[v]}`}>
      {v === "Private" ? <EyeOff className="h-3 w-3" /> : v === "Public" ? <Eye className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
      {v}
    </span>
  );
}

const tone = {
  Private: "bg-slate-900 text-white border-slate-900",
  Public: "bg-amber-50 text-amber-800 border-amber-200",
  Auditor: "bg-blue-50 text-[#0B5CFF] border-blue-200",
};

export function PrivacyThreatModel() {
  return (
    <section id="threat-model" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4 no-print">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B5CFF]" />
            Privacy &amp; Threat Model
          </h2>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            What HushBill keeps private, what stays public on BNB Smart Chain, and what an auditor can verify.
          </p>
        </div>
        <a
          href="https://github.com/xerxes-blip/hushbill/blob/main/THREAT-MODEL.md"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0B5CFF] hover:text-[#0B5CFF] shrink-0"
        >
          <FileSearch className="h-3.5 w-3.5" />
          Read THREAT-MODEL.md
        </a>
      </div>

      <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-semibold">Item</th>
              <th className="px-3 py-2 font-semibold">Visibility</th>
              <th className="px-3 py-2 font-semibold">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ROWS.map((r) => (
              <tr key={r.item} className="align-top">
                <td className="px-3 py-2.5 font-semibold text-slate-900">{r.item}</td>
                <td className="px-3 py-2.5">
                  <Badge v={r.visibility} />
                </td>
                <td className="px-3 py-2.5 text-slate-600 leading-relaxed min-w-[220px]">{r.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="sm:hidden divide-y divide-slate-100 rounded-xl border border-slate-200">
        {ROWS.map((r) => (
          <li key={r.item} className="p-3 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 min-w-0">{r.item}</span>
              <Badge v={r.visibility} />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{r.detail}</p>
          </li>
        ))}
      </ul>

      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 leading-relaxed">
        <span className="font-semibold text-amber-950">Honest limit (NEAR Intents ToS §7.1): </span>
        The confidential swap settles on the private shard, but the BSC deposit and payout are public and can be correlated
        by timing or amount. Mitigations: one-time deposit addresses, payouts from shared settlement addresses, batching or
        delaying payouts, avoiding uniquely identifying amounts, and settling from an embedded Confidential Intents balance.
      </div>
    </section>
  );
}
