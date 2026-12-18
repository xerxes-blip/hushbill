import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { isBscSymbol, isValidEvmAddress } from "@/lib/bsc-assets";
import { requestConfidentialQuote } from "@/lib/near-intents";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const originSymbol = String(body.originSymbol ?? "BNB").toUpperCase();
    const destinationSymbol = String(body.destinationSymbol ?? "USDT").toUpperCase();
    const amount = String(body.amount ?? "").trim();
    const recipient = String(body.recipient ?? "").trim();
    const refundTo = typeof body.refundTo === "string" && body.refundTo.trim() ? body.refundTo.trim() : recipient;
    const confidentiality = body.confidentiality === "advanced" ? "advanced" : "basic";
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";

    if (!isBscSymbol(originSymbol) || !isBscSymbol(destinationSymbol)) {
      return NextResponse.json({ error: "Assets must be USDT, USDC, or BNB on BSC." }, { status: 400 });
    }
    if (!isValidEvmAddress(recipient)) {
      return NextResponse.json({ error: "Recipient must be a valid BSC 0x address." }, { status: 400 });
    }
    if (!isValidEvmAddress(refundTo)) {
      return NextResponse.json({ error: "Refund address must be a valid BSC 0x address." }, { status: 400 });
    }
    if (!amount || Number(amount) <= 0) {
      return NextResponse.json({ error: "Amount must be a positive number." }, { status: 400 });
    }

    // Live 1Click Confidential Settlement (dry: false returns a real BSC mainnet depositAddress)
    const settlement = await requestConfidentialQuote({
      originSymbol,
      destinationSymbol,
      amount,
      recipient,
      refundTo,
      confidentiality,
      dry: false,
    });

    const depositQrDataUrl = settlement.depositAddress
      ? await QRCode.toDataURL(settlement.depositAddress, {
          margin: 1,
          width: 200,
          color: { dark: "#0F172A", light: "#FFFFFF" },
        })
      : null;

    return NextResponse.json({
      settlement,
      reference,
      depositQrDataUrl,
      statusEndpoint: settlement.depositAddress
        ? `https://1click.chaindefuser.com/v0/status?depositAddress=${encodeURIComponent(settlement.depositAddress)}`
        : null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to initialize confidential settlement" },
      { status: 400 }
    );
  }
}
