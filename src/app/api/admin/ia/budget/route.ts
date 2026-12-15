import { NextRequest, NextResponse } from "next/server";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { setBudget } from "@/lib/server/ai-usage";

/** Limite de gasto com IA do mês atual, em reais. */
export async function POST(request: NextRequest) {
  const admin = await isAllowed(["admin"]);
  if (!admin) return apiError("Apenas administradores podem alterar o limite.", 403);
  const body = (await request.json().catch(() => null)) as { limit?: unknown } | null;
  const limit = Number(
    String(body?.limit ?? "")
      .replace(/\./g, "")
      .replace(",", "."),
  );
  const result = await setBudget(limit);
  return result.ok ? NextResponse.json({ ok: true }) : apiError(result.error);
}
