import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HushBill — Private BNB Chain Invoicing & Auditor-Verifiable Receipts",
  description:
    "Private BNB Chain invoicing, creator payouts, and selective-disclosure verifiable receipts powered by NEAR Confidential Intents.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased">
        <Navbar />
        <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 pb-20">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">HushBill</span>
              <span>·</span>
              <span>Confidential Payments on BNB Smart Chain via NEAR Confidential Intents</span>
            </div>
            <div className="flex items-center gap-4">
              <span>1Click Mainnet</span>
              <span>·</span>
              <span>Agent API + Witnessed Log</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
