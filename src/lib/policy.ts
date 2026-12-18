import { BSC_ASSETS, type BscSymbol } from "./bsc-assets";

export interface AutoPayoutPolicy {
  agentLabel: string;
  perInvoiceUsdCap: number;
  dailyUsdCap: number;
  allowedAssets: BscSymbol[];
  timelockSeconds: number;
  frozen: boolean;
  ordinaryCooldownSeconds: number;
  freezeCooldownSeconds: number;
}

export interface PolicyEvaluation {
  allowed: boolean;
  reasons: string[];
  requiresTimelock: boolean;
  timelockSeconds: number;
  estimatedUsd: number;
  agentApiPolicyPayload: Record<string, unknown>;
}

export const DEFAULT_AUTO_PAYOUT_POLICY: AutoPayoutPolicy = {
  agentLabel: "hushbill-payroll-treasury-v1",
  perInvoiceUsdCap: 5000,
  dailyUsdCap: 25000,
  allowedAssets: ["USDT", "USDC", "BNB"],
  timelockSeconds: 300,
  frozen: false,
  ordinaryCooldownSeconds: 600,
  freezeCooldownSeconds: 0,
};

export function evaluatePayoutPolicy(
  policy: AutoPayoutPolicy,
  invoice: { asset: BscSymbol; amount: string; recipient: string; reference: string },
  estimatedUsd: number
): PolicyEvaluation {
  const reasons: string[] = [];

  if (policy.frozen) {
    reasons.push("Emergency agent_freeze is active — all outbound settlements are halted immediately (0s cooldown).");
  }
  if (!policy.allowedAssets.includes(invoice.asset)) {
    reasons.push(`Asset ${invoice.asset} is not in the policy allowlist (${policy.allowedAssets.join(", ") || "none"}).`);
  }
  if (estimatedUsd > policy.perInvoiceUsdCap) {
    reasons.push(
      `Invoice value ($${estimatedUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}) exceeds per-invoice USD cap ($${policy.perInvoiceUsdCap.toLocaleString("en-US")}).`
    );
  }
  if (estimatedUsd > policy.dailyUsdCap) {
    reasons.push(
      `Invoice value ($${estimatedUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}) exceeds daily USD cap ($${policy.dailyUsdCap.toLocaleString("en-US")}).`
    );
  }

  const allowed = reasons.length === 0;
  const requiresTimelock = allowed && policy.timelockSeconds > 0 && estimatedUsd >= 1000;

  const agentApiPolicyPayload = {
    version: 1,
    agent_label: policy.agentLabel,
    auth: {
      owner_credential: "webauthn_passkey",
      grant_header: "X-Grant-Token",
      emergency_freeze: {
        action: "agent_freeze",
        active: policy.frozen,
        cooldown_seconds: policy.freezeCooldownSeconds,
      },
      ordinary_change_cooldown_seconds: policy.ordinaryCooldownSeconds,
    },
    limits: {
      per_execution_usd: policy.perInvoiceUsdCap,
      rolling_24h_usd: policy.dailyUsdCap,
      timelock_seconds: policy.timelockSeconds,
    },
    allowlist: {
      chain: "bsc",
      assets: policy.allowedAssets.map((sym) => BSC_ASSETS[sym].assetId),
      confidential_only: true,
    },
    execution_preview: {
      type: "withdraw",
      chain: "bsc",
      asset: BSC_ASSETS[invoice.asset].assetId,
      recipient: invoice.recipient,
      reference: invoice.reference,
      confidential: true,
    },
  };

  return {
    allowed,
    reasons,
    requiresTimelock,
    timelockSeconds: policy.timelockSeconds,
    estimatedUsd,
    agentApiPolicyPayload,
  };
}
