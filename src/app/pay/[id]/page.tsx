import { notFound } from "next/navigation";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { findInvoiceById } from "@/lib/invoices";
import { PayInvoiceClient } from "@/components/PayInvoiceClient";

export const dynamic = "force-dynamic";

export default async function PayInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoice = findInvoiceById(id);
  if (!invoice) {
    notFound();
  }

  const hdrs = await headers();
  const host = hdrs.get("host") || "localhost:3000";
  const proto = hdrs.get("x-forwarded-proto") || "http";
  const shareUrl = `${proto}://${host}/pay/${invoice.shareToken || invoice.id}`;
  const invoiceQrDataUrl = await QRCode.toDataURL(shareUrl, {
    margin: 1,
    width: 180,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });

  return (
    <PayInvoiceClient
      invoice={invoice}
      shareUrl={shareUrl}
      invoiceQrDataUrl={invoiceQrDataUrl}
    />
  );
}
