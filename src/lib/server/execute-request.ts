import { logAlert } from "@/lib/server/alert-log";
import { db } from "@/lib/db";
import { coralAction } from "@/lib/services/actions";
import { applyDmaEligibility } from "@/lib/server/coral";
import { approvedNotice, executionProblemNotice } from "@/lib/notifications";
import { notifyAdmins, notifyUser, resolveRequestNotices } from "@/lib/server/notifications";

type ApprovedRequest = { id: string; version: number; actionType: string; coralContractId: string };
/**
 * Quem aprovou: um administrador (com justificativa opcional) ou a aprovação automática (actorId null).
 * `forced` marca a aprovação forçada de uma solicitação recusada, com os motivos da recusa para o histórico.
 */
type Approval = { actorId: string; justification?: string | null; forced?: { reasons: string[] } } | { actorId: null; reason: string };

export type ExecutionOutcome =
  { status: "COMPLETED"; execution: string } | { status: "EXECUTION_FAILED" | "EXECUTION_UNCERTAIN"; error: string };

/**
 * Move a solicitação de PENDING_REVIEW (ou de REJECTED, na aprovação forçada) para EXECUTING e aplica a ação no Coral.
 * Lança erro se outra decisão já foi registrada.
 */
export async function executeApprovedRequest(item: ApprovedRequest, approval: Approval): Promise<ExecutionOutcome> {
  const attemptId = crypto.randomUUID();
  const idempotencyKey = crypto.randomUUID();
  const forced = "forced" in approval ? approval.forced : undefined;
  await db.$transaction(async (tx) => {
    const changed = await tx.dmaRequest.updateMany({
      where: { id: item.id, version: item.version, status: forced ? "REJECTED" : "PENDING_REVIEW" },
      data: { status: "EXECUTING" },
    });
    if (!changed.count) throw new Error("A solicitação já recebeu uma decisão.");
    if (forced && approval.actorId !== null)
      await tx.auditEvent.create({
        data: {
          requestId: item.id,
          actorId: approval.actorId,
          event: "REQUEST_FORCE_APPROVED",
          details: {
            version: item.version,
            previousStatus: "REJECTED",
            justification: approval.justification || null,
            reasons: forced.reasons,
          },
        },
      });
    if (approval.actorId !== null)
      await tx.reviewDecision.create({
        data: {
          requestId: item.id,
          reviewerId: approval.actorId,
          requestVersion: item.version,
          decision: "APPROVE",
          justification: approval.justification || null,
        },
      });
    await tx.executionAttempt.create({
      data: { id: attemptId, requestId: item.id, idempotencyKey, integration: "coral", status: "IN_PROGRESS" },
    });
    await tx.auditEvent.create({
      data:
        approval.actorId === null
          ? {
              requestId: item.id,
              event: "REQUEST_AUTO_APPROVED_EXECUTION_STARTED",
              details: { version: item.version, idempotencyKey, reason: approval.reason },
            }
          : {
              requestId: item.id,
              actorId: approval.actorId,
              event: "REQUEST_APPROVED_EXECUTION_STARTED",
              details: { version: item.version, idempotencyKey },
            },
    });
  });
  try {
    const result = await applyDmaEligibility(item.coralContractId, coralAction(item.actionType));
    await db.$transaction([
      db.executionAttempt.update({
        where: { id: attemptId },
        data: { status: result.status, response: result.response as never, completedAt: new Date() },
      }),
      db.dmaRequest.update({ where: { id: item.id }, data: { status: "COMPLETED" } }),
      db.auditEvent.create({
        data: { requestId: item.id, actorId: approval.actorId, event: "CORAL_EXECUTION_COMPLETED", details: { status: result.status } },
      }),
    ]);
    await announceExecution(item.id, "COMPLETED");
    return { status: "COMPLETED", execution: result.status };
  } catch (error) {
    const uncertain = !!(error && typeof error === "object" && "uncertain" in error && error.uncertain);
    const response = error && typeof error === "object" && "response" in error ? error.response : undefined;
    const status = uncertain ? "UNCERTAIN" : "FAILED";
    await db.$transaction([
      db.executionAttempt.update({
        where: { id: attemptId },
        data: {
          status,
          errorCode: error instanceof Error ? error.message.slice(0, 200) : "CORAL_ERROR",
          response: (response ?? undefined) as never,
          completedAt: new Date(),
        },
      }),
      db.dmaRequest.update({ where: { id: item.id }, data: { status: uncertain ? "EXECUTION_UNCERTAIN" : "EXECUTION_FAILED" } }),
      db.auditEvent.create({
        data: {
          requestId: item.id,
          actorId: approval.actorId,
          event: uncertain ? "CORAL_EXECUTION_UNCERTAIN" : "CORAL_EXECUTION_FAILED",
          details: { message: error instanceof Error ? error.message : "Falha" },
        },
      }),
    ]);
    logAlert(uncertain ? "EXECUCAO_INCERTA" : "EXECUCAO_FALHOU", item.id);
    await announceExecution(item.id, uncertain ? "UNCERTAIN" : "FAILED");
    return {
      status: uncertain ? "EXECUTION_UNCERTAIN" : "EXECUTION_FAILED",
      error: error instanceof Error ? error.message : "Falha na execução.",
    };
  }
}

/** Avisa quem abriu a solicitação do resultado; se a ação não foi aplicada, os administradores também ficam sabendo. */
async function announceExecution(requestId: string, result: "COMPLETED" | "FAILED" | "UNCERTAIN") {
  // O aviso nunca pode alterar o resultado da execução: um erro aqui não pode virar "falha" de uma ação que o Coral aplicou.
  try {
    await sendExecutionNotices(requestId, result);
  } catch (error) {
    console.error("[notificacao] não foi possível avisar o resultado da execução", error instanceof Error ? error.message : error);
  }
}

async function sendExecutionNotices(requestId: string, result: "COMPLETED" | "FAILED" | "UNCERTAIN") {
  const item = await db.dmaRequest.findUnique({
    where: { id: requestId },
    select: { contractName: true, actionType: true, requesterId: true },
  });
  if (!item) return;
  await resolveRequestNotices(requestId);
  if (result === "COMPLETED") return notifyUser(item.requesterId, approvedNotice(item), { requestId });
  await notifyUser(item.requesterId, executionProblemNotice(item, result === "UNCERTAIN", false), { requestId });
  await notifyAdmins(executionProblemNotice(item, result === "UNCERTAIN", true), { requestId, exceptUserId: item.requesterId });
}
