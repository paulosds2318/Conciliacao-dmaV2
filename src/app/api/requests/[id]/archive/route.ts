import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { ARCHIVABLE_STATUSES } from "@/lib/services/request-policy";
type Context = { params: Promise<{ id: string }> };

/**
 * Exclui da lista de devolvidas: a solicitação vira ARCHIVED e continua guardada no histórico (acompanhamento geral), com o motivo,
 * o status anterior e quem excluiu. Nada é apagado: documentos, análises e eventos permanecem.
 */
export async function POST(request: Request, { params }: Context) {
  const user = await isAllowed(["admin"]);
  if (!user) return apiError("Apenas o administrador pode excluir solicitações devolvidas.", 403);
  const body = (await request.json().catch(() => null)) as { reason?: unknown } | null;
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!reason) return apiError("Informe o motivo da exclusão.");
  if (reason.length > 2000) return apiError("O motivo da exclusão deve ter no máximo 2.000 caracteres.");
  const { id } = await params;
  const item = await db.dmaRequest.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!item) return apiError("Solicitação não encontrada.", 404);
  if (!ARCHIVABLE_STATUSES.includes(item.status))
    return apiError("Só solicitações devolvidas, com análise não concluída ou canceladas podem ser excluídas.", 409);
  try {
    await db.$transaction(async (tx) => {
      const changed = await tx.dmaRequest.updateMany({ where: { id, status: item.status }, data: { status: "ARCHIVED" } });
      if (!changed.count) throw new Error("A solicitação mudou de status; atualize a tela e tente novamente.");
      await tx.auditEvent.create({
        data: { requestId: id, actorId: user.id, event: "REQUEST_ARCHIVED", details: { previousStatus: item.status, reason } },
      });
    });
    return NextResponse.json({ status: "ARCHIVED" });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Não foi possível excluir a solicitação.", 409);
  }
}
