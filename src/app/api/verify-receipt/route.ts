import { NextRequest, NextResponse } from "next/server";
import {
  fetchTransparencyCheckpoint,
  SAMPLE_VERIFIED_RECEIPTS,
  verifyReceiptOrReference,
} from "@/lib/near-intents";

export const dynamic = "force-dynamic";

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
  try {
    const body = (await req.json()) as Record<string, unknown>;
    let receiptJson: unknown = undefined;
    if (body.receiptJson) {
      if (typeof body.receiptJson === "string") {
        receiptJson = JSON.parse(body.receiptJson);
      } else {
        receiptJson = body.receiptJson;
      }
    }

    const reference = typeof body.reference === "string" ? body.reference : undefined;
    const expectedReference =
      typeof body.expectedReference === "string" && body.expectedReference.trim()
        ? body.expectedReference.trim()
        : undefined;

    const result = await verifyReceiptOrReference({
      receiptJson,
      reference,
      expectedReference,
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        verified: false,
        error: error instanceof Error ? error.message : "Invalid receipt JSON or request",
      },
      { status: 400 }
    );
  }
}
