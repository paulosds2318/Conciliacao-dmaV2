import { NextResponse } from "next/server";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { syncModelCatalog } from "@/lib/server/ai-models";

/** Atualiza a lista de modelos disponíveis no OpenRouter. */
export async function POST() {
  const admin = await isAllowed(["admin"]);
  if (!admin) return apiError("Apenas administradores podem sincronizar os modelos.", 403);
  try {
    return NextResponse.json({ count: await syncModelCatalog() });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Não foi possível sincronizar os modelos.", 502);
  }
}
