import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";

/** Apaga os avisos já lidos da própria pessoa. */
export async function POST() {
  const user = await getUser();
  if (!user) return apiError("Sessão expirada.", 401);
  const result = await db.notification.deleteMany({ where: { userId: user.id, readAt: { not: null } } });
  return NextResponse.json({ cleared: result.count });
}
