import { checkCardDeposit } from "@/lib/deposit-check";
import { isCardProtection } from "@/lib/services/actions";
import { logAlert } from "@/lib/server/alert-log";
import { db } from "@/lib/db";
import { comparePdfs } from "@/lib/server/openrouter";
import { contractLayoutReasons, voucherDuplicatesContractReasons, voucherIsContractReasons } from "@/lib/server/contract-layout";
import { executeApprovedRequest } from "@/lib/server/execute-request";
import {
  autoApprovalEnabled,
  detectPartnerFromText,
  getContractNumberRejectionReasons,
  getIdentityRejectionReasons,
  isPartnerAutoApprovable,
} from "@/lib/server/identity-check";
import { analysisFailedNotice, newRequestNotice, rejectedNotice } from "@/lib/notifications";
import { notifyAdmins, notifyUser } from "@/lib/server/notifications";
import { getModelConfig } from "@/lib/server/ai-models";
import { extractPdfText } from "@/lib/server/pdf-text";
import { getStoredPdf } from "@/lib/server/storage";

/** Sem voucher (Considerar DMA) a IA confere somente o número do contrato anexado contra o contrato validado no Coral. */
export async function analyzeRequest(requestId: string, version: number, voucherKey: string | null, contractKey: string) {
  let analyzed;
  const modelName = (await getModelConfig()).primary;
  try {
    const { contractName, actionType } = await db.dmaRequest.findUniqueOrThrow({
      where: { id: requestId },
      select: { contractName: true, actionType: true },
    });
    const [voucher, contract] = await Promise.all([voucherKey ? getStoredPdf(voucherKey) : null, getStoredPdf(contractKey)]);
    const [aiComparison, voucherText, contractText] = await Promise.all([
      comparePdfs(voucher, contract, contractName, { requestId }),
      voucher ? extractPdfText(voucher) : null,
      extractPdfText(contract),
    ]);
    const comparison = {
      ...aiComparison,
      // Proteção do cartão de crédito: confere se o contrato traz a caução exigida. Só alerta o administrador; a decisão é dele.
      ...(isCardProtection(actionType) ? { cardDeposit: checkCardDeposit(contractText, aiComparison.depositAmount) } : {}),
      voucherTextAvailable: voucherText !== null,
      voucherTextOrigin: voucherText ? detectPartnerFromText(voucherText) : null,
    };
    // O contrato tem que ser o modelo padrão da Foco e o voucher não pode ser um contrato. Se algum dos dois falhar, só isso é
    // apontado: número e dados do cliente lidos num documento errado seriam consequência, e mais ruído para quem vai corrigir.
    const documentReasons = [
      ...contractLayoutReasons(contractText),
      ...(voucher ? voucherIsContractReasons({ text: voucherText, ai: comparison.voucherIsContract }) : []),
      ...(voucher ? voucherDuplicatesContractReasons({ voucherText, contractText }) : []),
    ];
    const rejectionReasons = documentReasons.length
      ? documentReasons
      : [
          ...getContractNumberRejectionReasons(comparison.contractNumber),
          ...(voucher ? getIdentityRejectionReasons(comparison.identity, comparison.reservation) : []),
        ];
    const status = rejectionReasons.length ? "REJECTED" : "PENDING_REVIEW";
    const analysisStatus = rejectionReasons.length ? "AUTO_REJECTED" : "COMPLETED";
    const savedComparison = rejectionReasons.length
      ? { ...comparison, summary: `Solicitação recusada automaticamente pela validação documental. Motivos: ${rejectionReasons.join(" ")}` }
      : comparison;

    await db.$transaction(async (tx) => {
      await tx.aiAnalysis.create({
        data: {
          requestId,
          requestVersion: version,
          provider: "openrouter",
          model: modelName,
          status: analysisStatus,
          comparison: savedComparison as never,
          confidence: comparison.confidence,
        },
      });
      await tx.dmaRequest.update({ where: { id: requestId }, data: { status } });
      await tx.auditEvent.create({
        data: {
          requestId,
          event: "AI_ANALYSIS_COMPLETED",
          details: { version, status, matches: comparison.matches, rejected: rejectionReasons.length > 0 },
        },
      });
      if (rejectionReasons.length) {
        await tx.auditEvent.create({ data: { requestId, event: "AI_AUTO_REJECTED", details: { version, reasons: rejectionReasons } } });
      }
    });
    analyzed = {
      status,
      comparison: savedComparison,
      rejectionReasons,
      depositMissing: isCardProtection(actionType) && !comparison.cardDeposit?.ok,
      autoApprove:
        autoApprovalEnabled() &&
        !!voucher &&
        !isCardProtection(actionType) &&
        !rejectionReasons.length &&
        isPartnerAutoApprovable(comparison),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha na análise documental.";
    await db.$transaction([
      db.aiAnalysis.create({
        data: {
          requestId,
          requestVersion: version,
          provider: "openrouter",
          model: modelName,
          status: "FAILED",
          errorCode: message.slice(0, 200),
        },
      }),
      db.dmaRequest.update({ where: { id: requestId }, data: { status: "ANALYSIS_FAILED" } }),
      db.auditEvent.create({ data: { requestId, event: "AI_ANALYSIS_FAILED", details: { version, message: message.slice(0, 500) } } }),
    ]);
    logAlert("ANALISE_FALHOU", requestId);
    await announceAnalysisFailure(requestId);
    return { ok: false as const, error: message };
  }
  const { autoApprove, depositMissing, ...result } = analyzed;
  await announceAnalysis(requestId, result.status, result.rejectionReasons, autoApprove, depositMissing);
  if (!autoApprove) return { ok: true as const, ...result };
  return { ok: true as const, ...result, status: (await autoApprovePartnerVoucher(requestId, version)) ?? result.status };
}

/** Voucher Rentalcars ou Rentcars conferido: executa a ação no Coral sem aguardar o administrador. Devolve o novo status, ou null se seguir para aprovação manual. */
async function autoApprovePartnerVoucher(requestId: string, version: number) {
  const item = await db.dmaRequest.findUnique({ where: { id: requestId }, select: { actionType: true, coralContractId: true } });
  if (!item?.coralContractId) return null;
  const demoRecord = await db.auditEvent.findFirst({ where: { requestId, event: "DEMO_REQUEST_CREATED" }, select: { id: true } });
  if (demoRecord) return null;
  try {
    const outcome = await executeApprovedRequest(
      { id: requestId, version, actionType: item.actionType, coralContractId: item.coralContractId },
      { actorId: null, reason: "Voucher Rentalcars/Rentcars com dados do cliente conferidos com o contrato." },
    );
    return outcome.status;
  } catch {
    return null;
  }
}

/** A análise falhou por erro (não por recusa): quem abriu precisa tentar de novo. */
async function announceAnalysisFailure(requestId: string) {
  try {
    const item = await db.dmaRequest.findUnique({
      where: { id: requestId },
      select: { contractName: true, actionType: true, requesterId: true },
    });
    if (item) await notifyUser(item.requesterId, analysisFailedNotice(item), { requestId });
  } catch (error) {
    console.error("[notificacao] não foi possível avisar a falha da análise", error instanceof Error ? error.message : error);
  }
}

/** Avisa quem precisa agir: os administradores (há solicitação para decidir) ou quem abriu (recusa na validação). */
async function announceAnalysis(requestId: string, status: string, reasons: string[], autoApprove: boolean, depositMissing: boolean) {
  try {
    await sendAnalysisNotices(requestId, status, reasons, autoApprove, depositMissing);
  } catch (error) {
    console.error("[notificacao] não foi possível avisar o resultado da análise", error instanceof Error ? error.message : error);
  }
}

async function sendAnalysisNotices(requestId: string, status: string, reasons: string[], autoApprove: boolean, depositMissing: boolean) {
  const item = await db.dmaRequest.findUnique({
    where: { id: requestId },
    select: { contractName: true, actionType: true, requesterId: true, requester: { select: { name: true } } },
  });
  if (!item) return;
  if (status === "REJECTED") await notifyUser(item.requesterId, rejectedNotice(item, reasons.join(" ") || null, true), { requestId });
  // Aprovação automática segue direto para a execução: não há o que o administrador decidir.
  else if (status === "PENDING_REVIEW" && !autoApprove)
    await notifyAdmins(newRequestNotice(item, item.requester.name, { depositMissing }), { requestId, exceptUserId: item.requesterId });
}
