import { Suspense } from "react";
import { fetchTransparencyCheckpoint } from "@/lib/near-intents";
import { SAMPLE_VERIFIED_RECEIPTS } from "@/lib/receipts";
import { VerifyReceiptClient } from "@/components/VerifyReceiptClient";
import { MainnetSettlementVerifier } from "@/components/MainnetSettlementVerifier";
import { PrivacyThreatModel } from "@/components/PrivacyThreatModel";

export const dynamic = "force-dynamic";

export default async function VerifyPage() {
  const checkpoint = await fetchTransparencyCheckpoint();
  const samples = SAMPLE_VERIFIED_RECEIPTS.map((s) => ({
    id: s.id,
    label: s.label,
    reference: s.reference,
    humanAmount: s.humanAmount,
    assetSymbol: s.assetSymbol,
    receipt: s.receipt,
  }));

  return (
    <div className="space-y-6">
      <MainnetSettlementVerifier />
      <div className="no-print">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
              Loading receipt verifier…
            </div>
          }
        >
          <VerifyReceiptClient initialCheckpoint={checkpoint} samples={samples} />
        </Suspense>
      </div>
      <PrivacyThreatModel />
    </div>
  );
}
