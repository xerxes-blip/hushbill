import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { createInvoice, listAllInvoices } from "@/lib/invoices";

export const dynamic = "force-dynamic";

export async function GET() {
  const invoices = listAllInvoices();
  return NextResponse.json({ invoices });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const invoice = createInvoice({
      issuerName: String(body.issuerName ?? ""),
      reference: String(body.reference ?? ""),
      recipient: String(body.recipient ?? ""),
      asset: String(body.asset ?? "USDT"),
      amount: String(body.amount ?? ""),
      memo: typeof body.memo === "string" ? body.memo : "",
    });

    const origin = req.nextUrl.origin;
    const payPath = `/pay/${invoice.shareToken || invoice.id}`;
    const shareUrl = `${origin}${payPath}`;
    const qrDataUrl = await QRCode.toDataURL(shareUrl, {
      margin: 1,
      width: 220,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });

    return NextResponse.json(
      {
        invoice,
        payPath,
        shareUrl,
        qrDataUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create invoice" },
      { status: 400 }
    );
  }
}
