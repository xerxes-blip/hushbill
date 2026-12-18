"use client";

import { useEffect, useState } from "react";
import { Activity, CheckCircle2, Lock, RefreshCw, ShieldAlert } from "lucide-react";
import type { LiveHealthStatus } from "@/lib/near-intents";

export function MainnetStatusBar() {
  const [health, setHealth] = useState<LiveHealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadHealth() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) throw new Error("Health endpoint returned " + res.status);
      const data = (await res.json()) as LiveHealthStatus;
      setHealth(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load live mainnet status");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHealth();
  }, []);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Activity className="h-4 w-4 text-[#0B5CFF]" />
          <span>Live Mainnet Telemetry</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
          {loading ? (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#0B5CFF]" />
              Probing 1Click, Agent API &amp; Witnessed Transparency Log…
            </span>
          ) : error || !health ? (
            <span className="inline-flex items-center gap-1.5 text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
              <ShieldAlert className="h-3.5 w-3.5" />
              {error || "Status unavailable"}
            </span>
          ) : (
            <>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium ${
                  health.oneClick.confidentialReady
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-amber-50 border-amber-200 text-amber-700"
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                1Click Confidential:{" "}
                {health.oneClick.confidentialReady
                  ? `Live (HTTP ${health.oneClick.confidentialQuoteStatus} · ~${health.oneClick.sampleQuoteEstimateSeconds ?? 38}s)`
                  : "Offline"}
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-700 font-medium">
                BSC Assets: {health.oneClick.bscAssetCount} (1Click) · {health.agentApi.bscAssetCount} (Agent API)
              </span>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium ${
                  health.agentApi.authenticated
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Agent API: {health.agentApi.authenticated ? "Authenticated" : "Unverified"}
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-blue-200 bg-blue-50 text-[#0B5CFF] font-mono">
                Log Tree #{health.transparencyLog.treeSize.toLocaleString()}
              </span>
            </>
          )}

          <button
            type="button"
            onClick={() => void loadHealth()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh live mainnet status"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>
    </section>
  );
}
