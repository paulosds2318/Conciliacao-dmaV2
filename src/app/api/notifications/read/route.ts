import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getUser } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";

const schema = z.object({ ids: z.array(z.string().min(1)).max(50).optional() });

/** Marca como lidos os avisos informados (ou todos, sem lista). Só mexe nos avisos da própria pessoa. */
export async function POST(request: NextRequest) {
  const user = await getUser();
  if (!user) return apiError("Sessão expirada.", 401);
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return apiError("Pedido inválido.");
  const result = await db.notification.updateMany({
    where: { userId: user.id, readAt: null, ...(parsed.data.ids ? { id: { in: parsed.data.ids } } : {}) },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ marked: result.count });
}
