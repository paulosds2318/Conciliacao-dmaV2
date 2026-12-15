import { db } from "@/lib/db";
import type { NotificationDraft } from "@/lib/notifications";

type Target = { requestId?: string };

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

/** Um aviso para cada administrador ativo. */
export async function notifyAdmins(draft: NotificationDraft, target: Target = {}) {
  try {
    const admins = await db.user.findMany({ where: { role: "admin", NOT: { banned: true } }, select: { id: true } });
    if (admins.length)
      await db.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, ...draft, requestId: target.requestId })) });
  } catch (error) {
    console.error("[notificacao] não foi possível avisar os administradores", error instanceof Error ? error.message : error);
  }
}
