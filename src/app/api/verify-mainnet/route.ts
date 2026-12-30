import { NextRequest, NextResponse } from "next/server";
import {
  MainnetInputError,
  parseMainnetInput,
  verifyMainnetSettlement,
  LIVE_MAINNET_SETTLEMENT,
} from "@/lib/mainnet-verify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    description:
      "POST a BSC mainnet deposit and payout transaction pair to verify a NEAR Intents confidential settlement live against BSC mainnet JSON-RPC and the NEAR witnessed transparency log.",
    input: {
      invoiceId: "string (optional)",
      depositTxHash: "0x + 64 hex",
      payoutTxHash: "0x + 64 hex",
      expectedDepositAddress: "0x + 40 hex",
      expectedRecipient: "0x + 40 hex",
      correlationId: "string (optional)",
    },
    liveExample: LIVE_MAINNET_SETTLEMENT,
  });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ valid: false, error: "Request body must be valid JSON." }, { status: 400 });
  }

  let input;
  try {
    input = parseMainnetInput(body);
  } catch (e) {
    if (e instanceof MainnetInputError) {
      return NextResponse.json({ valid: false, error: e.message, reasons: [e.message] }, { status: 400 });
    }
    throw e;
  }

  try {
    const result = await verifyMainnetSettlement(input);
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json(
      {
        valid: false,
        error: "BSC mainnet verification could not be completed.",
        reasons: [e instanceof Error ? e.message : "Unknown RPC error"],
      },
      { status: 502 }
    );
  }
}
