import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { correctStoredNameComparison } from "@/lib/server/openrouter";
import { recoverStaleRequests } from "@/lib/server/stale-requests";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Context) {
  const user = await isAllowed(["attendant", "admin"]);
  if (!user) return apiError("Não autorizado.", 401);
  const { id } = await params;
  await recoverStaleRequests({ id });
  const item = await db.dmaRequest.findUnique({
    where: { id },
    include: {
      requester: { select: { id: true, name: true, email: true } },
      documents: { orderBy: [{ version: "desc" }, { kind: "asc" }] },
      analyses: { orderBy: { createdAt: "desc" } },
      decisions: { orderBy: { createdAt: "desc" }, include: { reviewer: { select: { name: true, email: true } } } },
      executionAttempts: { orderBy: { createdAt: "desc" } },
      auditEvents: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true, email: true } } } },
    },
  });
  if (!item) return apiError("Solicitação não encontrada.", 404);
  if (user.role === "attendant" && item.requesterId !== user.id) return apiError("Sem acesso a esta solicitação.", 403);
  // Só o administrador vê que a aprovação foi automática (e o motivo dela): para o atendente é uma aprovação como outra qualquer.
  const auditEvents =
    user.role === "admin"
      ? item.auditEvents
      : item.auditEvents.map((event) =>
          event.event === "REQUEST_AUTO_APPROVED_EXECUTION_STARTED"
            ? {
                ...event,
                event: "REQUEST_APPROVED_EXECUTION_STARTED",
                details: { version: (event.details as { version?: number } | null)?.version ?? item.version },
              }
            : event,
        );
  const request = {
    ...item,
    auditEvents,
    analyses: item.analyses.map((analysis) => ({ ...analysis, comparison: correctStoredNameComparison(analysis.comparison) })),
  };
  return NextResponse.json({ request });
}
