import { NextRequest, NextResponse } from "next/server";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { setManualFx } from "@/lib/server/ai-usage";

/** Cotação do dólar fixada por um administrador; vazio ou 0 remove a fixa e volta a valer a PTAX. */
export async function POST(request: NextRequest) {
  const admin = await isAllowed(["admin"]);
  if (!admin) return apiError("Apenas administradores podem alterar a cotação.", 403);
  const body = (await request.json().catch(() => null)) as { rate?: unknown } | null;
  const text = String(body?.rate ?? "").trim();
  const rate = text === "" ? 0 : Number(text.replace(/\./g, "").replace(",", "."));
  const result = await setManualFx(rate, admin.id);
  return result.ok ? NextResponse.json({ ok: true }) : apiError(result.error);
}
