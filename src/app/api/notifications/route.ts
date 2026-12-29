import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/server/auth";
import { pruneNotifications } from "@/lib/server/notifications";
import { apiError } from "@/lib/server/http";

/** Avisos da pessoa logada: todos os não lidos (até 100) mais os lidos mais recentes, até completar 20, e quantos ainda não foram lidos. */
export async function GET() {
  const user = await getUser();
  if (!user) return apiError("Sessão expirada.", 401);
  await pruneNotifications(user.id);
  const select = { id: true, kind: true, title: true, message: true, href: true, readAt: true, createdAt: true } as const;
  const [naoLidos, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id, readAt: null }, orderBy: { createdAt: "desc" }, take: 100, select }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  // O contador e a lista andam juntos: nenhum aviso não lido fica de fora; os lidos só completam a lista.
  const lidos =
    naoLidos.length < 20
      ? await db.notification.findMany({
          where: { userId: user.id, readAt: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 20 - naoLidos.length,
          select,
        })
      : [];
  const items = [...naoLidos, ...lidos].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return NextResponse.json({ items, unread });
}
