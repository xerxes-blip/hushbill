import { NextRequest, NextResponse } from "next/server";
import { fetchTransparencyCheckpoint } from "@/lib/near-intents";
import { SAMPLE_VERIFIED_RECEIPTS, verifyReceiptOrReference } from "@/lib/receipts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function bad(error: string) {
  return NextResponse.json({ verified: false, error }, { status: 400 });
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export async function GET() {
  const checkpoint = await fetchTransparencyCheckpoint();
  return NextResponse.json({
    checkpoint,
    samples: SAMPLE_VERIFIED_RECEIPTS.map((s) => ({
      id: s.id,
      label: s.label,
      reference: s.reference,
      humanAmount: s.humanAmount,
      assetSymbol: s.assetSymbol,
      receipt: s.receipt,
    })),
  });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return bad("Request body must be valid JSON.");
  }
  if (!isPlainObject(body)) {
    return bad("Request body must be a JSON object.");
  }

  let receiptJson: unknown = undefined;
  if (body.receiptJson !== undefined && body.receiptJson !== null && body.receiptJson !== "") {
    if (typeof body.receiptJson === "string") {
      try {
        receiptJson = JSON.parse(body.receiptJson);
      } catch {
        return bad("Receipt JSON could not be parsed. Paste the full receipt object issued by the NEAR Agent API.");
      }
    } else {
      receiptJson = body.receiptJson;
    }
    if (!isPlainObject(receiptJson)) {
      return bad("Receipt must be a JSON object (not an array, string or null).");
    }
  }

  const reference = typeof body.reference === "string" ? body.reference : undefined;
  const expectedReference =
    typeof body.expectedReference === "string" && body.expectedReference.trim()
      ? body.expectedReference.trim()
      : undefined;

  if (receiptJson === undefined && !reference) {
    return bad("Provide a receipt JSON or an invoice reference.");
  }

  try {
    const result = await verifyReceiptOrReference({ receiptJson, reference, expectedReference });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { verified: false, error: "Verification could not be completed. Please try again." },
      { status: 500 }
    );
  }
}
