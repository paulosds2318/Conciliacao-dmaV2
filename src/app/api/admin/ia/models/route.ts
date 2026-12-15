import { NextRequest, NextResponse } from "next/server";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { saveModelConfig } from "@/lib/server/ai-models";

/** Troca o modelo principal e o reserva da análise de documentos (fica no histórico). */
export async function POST(request: NextRequest) {
  const admin = await isAllowed(["admin"]);
  if (!admin) return apiError("Apenas administradores podem trocar o modelo.", 403);
  const body = (await request.json().catch(() => null)) as { primary?: unknown; fallback?: unknown } | null;
  const result = await saveModelConfig({ id: admin.id, name: admin.name }, String(body?.primary ?? ""), String(body?.fallback ?? ""));
  return result.ok ? NextResponse.json({ ok: true }) : apiError(result.error);
}
