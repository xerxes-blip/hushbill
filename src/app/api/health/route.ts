import { NextResponse } from "next/server";
import { getLiveHealthStatus } from "@/lib/near-intents";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const status = await getLiveHealthStatus();
    return NextResponse.json(status);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Health check failed" },
      { status: 500 }
    );
  }
}
