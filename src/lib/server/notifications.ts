import { db } from "@/lib/db";
import type { NotificationDraft } from "@/lib/notifications";

type Target = { requestId?: string; exceptUserId?: string };

/**
 * Grava um aviso para uma pessoa. Nunca interrompe o fluxo que o chamou: se o aviso falhar, a aprovação, a análise ou o
 * lote seguem normalmente e a falha só fica no log do servidor.
 */
export async function notifyUser(userId: string, draft: NotificationDraft, target: Target = {}) {
  try {
    await db.notification.create({ data: { userId, ...draft, requestId: target.requestId } });
  } catch (error) {
    console.error("[notificacao] não foi possível gravar o aviso", error instanceof Error ? error.message : error);
  }
}

/**
 * A solicitação foi decidida (ou cancelada): os avisos que pediam ação deixam de pedir e ficam lidos para todos os
 * administradores. Por padrão só o de "nova solicitação"; `kinds` inclui outros, como o de problema na execução.
 */
export async function resolveRequestNotices(requestId: string, kinds: string[] = ["REQUEST_RECEIVED"]) {
  try {
    await db.notification.updateMany({ where: { requestId, kind: { in: kinds }, readAt: null }, data: { readAt: new Date() } });
  } catch (error) {
    console.error("[notificacao] não foi possível resolver os avisos", error instanceof Error ? error.message : error);
  }
}

/** Avisos lidos há mais de 7 dias, ou com mais de 30 dias de qualquer jeito, são apagados. */
export async function pruneNotifications(userId: string) {
  const day = 86_400_000;
  await db.notification
    .deleteMany({
      where: { userId, OR: [{ readAt: { lt: new Date(Date.now() - 7 * day) } }, { createdAt: { lt: new Date(Date.now() - 30 * day) } }] },
    })
    .catch(() => undefined);
}

/** Um aviso para cada administrador ativo, exceto quem causou o evento (`exceptUserId`), que já sabe. */
export async function notifyAdmins(draft: NotificationDraft, target: Target = {}) {
  try {
    const admins = await db.user.findMany({
      where: { role: "admin", NOT: { banned: true }, ...(target.exceptUserId ? { id: { not: target.exceptUserId } } : {}) },
      select: { id: true },
    });
    if (admins.length)
      await db.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, ...draft, requestId: target.requestId })) });
  } catch (error) {
    console.error("[notificacao] não foi possível avisar os administradores", error instanceof Error ? error.message : error);
  }
}
