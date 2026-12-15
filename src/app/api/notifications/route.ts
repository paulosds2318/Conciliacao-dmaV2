import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/server/auth";
import { pruneNotifications } from "@/lib/server/notifications";
import { apiError } from "@/lib/server/http";

/** Avisos da pessoa logada: os 20 mais recentes e quantos ainda não foram lidos. */
export async function GET() {
  const user = await getUser();
  if (!user) return apiError("Sessão expirada.", 401);
  await pruneNotifications(user.id);
  const [items, unread] = await Promise.all([
    db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, kind: true, title: true, message: true, href: true, readAt: true, createdAt: true },
    }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  return NextResponse.json({ items, unread });
}
