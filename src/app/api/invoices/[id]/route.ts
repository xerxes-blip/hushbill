import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { findInvoiceById } from "@/lib/invoices";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const invoice = findInvoiceById(id);
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const payPath = `/pay/${invoice.shareToken || invoice.id}`;
  const shareUrl = `${req.nextUrl.origin}${payPath}`;
  const qrDataUrl = await QRCode.toDataURL(shareUrl, {
    margin: 1,
    width: 200,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });

  return NextResponse.json({ invoice, payPath, shareUrl, qrDataUrl });
}
