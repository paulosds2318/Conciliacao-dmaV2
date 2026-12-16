import { NextRequest, NextResponse, after } from "next/server";
import { db } from "@/lib/db";
import { isAllowed } from "@/lib/server/auth";
import { apiError } from "@/lib/server/http";
import { lookupContract } from "@/lib/server/coral";
import { parseDocumentRemovalHistory } from "@/lib/server/document-removals";
import { analyzeRequest } from "@/lib/server/analyze-request";
import { recoverStaleRequests } from "@/lib/server/stale-requests";
import { removeStoredPdf, storePdf } from "@/lib/server/storage";
import { createRequestSchema } from "@/lib/validators/request";
import { isRequestAction } from "@/lib/services/actions";
import { requiresVoucher } from "@/lib/services/request-policy";
import { checkContractAccess } from "@/lib/server/store-access";
import { resolveContractStore } from "@/lib/stores";
import { attachmentError } from "@/lib/server/attachment-check";
import { wasAutoApproved } from "@/lib/services/request-status";
export const maxDuration = 150;
export async function GET() {
  const user = await isAllowed(["attendant", "admin"]);
  if (!user) return apiError("Não autorizado.", 401);
  const where = user.role === "attendant" ? { requesterId: user.id } : {};
  await recoverStaleRequests(where);
  const requests = await db.dmaRequest.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: {
      requester: { select: { id: true, name: true, email: true } },
      analyses: { orderBy: { createdAt: "desc" }, take: 1 },
      decisions: { orderBy: { createdAt: "desc" }, take: 1, include: { reviewer: { select: { name: true, email: true } } } },
      auditEvents: {
        where: { event: { in: ["REQUEST_REOPENED", "REQUEST_AUTO_APPROVED_EXECUTION_STARTED"] } },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { actor: { select: { id: true, name: true, email: true } } },
      },
      _count: { select: { documents: true } },
    },
  });
  // A lista usa os eventos de reabertura; a aprovação automática vira um indicador próprio.
  return NextResponse.json({
    requests: requests.map(({ auditEvents, ...item }) => ({
      ...item,
      auditEvents: auditEvents.filter((event) => event.event === "REQUEST_REOPENED"),
      // Só o administrador vê que a aprovação foi automática; para o atendente ela é uma aprovação como outra qualquer.
      autoApproved:
        user.role === "admin" &&
        wasAutoApproved(
          auditEvents.find((event) => event.event === "REQUEST_AUTO_APPROVED_EXECUTION_STARTED")?.createdAt,
          item.decisions[0]?.createdAt,
        ),
    })),
  });
}
export async function POST(request: NextRequest) {
  const user = await isAllowed(["attendant"]);
  if (!user) return apiError("Não autorizado.", 401);
  const form = await request.formData();
  const parsed = createRequestSchema.safeParse({
    actionType: form.get("actionType"),
    contractName: form.get("contractName"),
    observations: form.get("observations") ?? "",
  });
  if (!parsed.success || !isRequestAction(parsed.data.actionType)) return apiError("Selecione uma ação e informe o contrato.");
  const accessError = await checkContractAccess(user, parsed.data.contractName);
  if (accessError) return apiError(accessError, 403);
  const needsVoucher = requiresVoucher(parsed.data.actionType);
  const voucher = needsVoucher ? form.get("voucher") : null;
  const contractFile = form.get("contract");
  if (!(contractFile instanceof File) || contractFile.size === 0) return apiError("Anexe o contrato (PDF ou imagem).");
  if (needsVoucher && (!(voucher instanceof File) || voucher.size === 0))
    return apiError("Anexe o voucher e o contrato (PDF ou imagem). Os dois arquivos são obrigatórios para desconsiderar DMA.");
  const attachmentProblem = await attachmentError({ voucher: voucher instanceof File ? voucher : null, contract: contractFile });
  if (attachmentProblem) return apiError(attachmentProblem);
  let coral;
  try {
    coral = await lookupContract(parsed.data.contractName);
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Falha na validação do Coral.", 502);
  }
  if (!coral) return apiError("Não encontramos esse contrato no Coral. Confira o número informado ou confirme se ele existe.", 422);
  const coralAccessError = await checkContractAccess(user, coral.number, coral.store);
  if (coralAccessError) return apiError(coralAccessError, 403);
  if (!coral.id)
    return apiError(
      "O Coral não retornou o identificador interno deste contrato. Não é possível abrir uma solicitação para ele agora.",
      422,
    );
  const requestId = crypto.randomUUID();
  const stored: Array<{ storageKey: string }> = [];
  try {
    const [voucherMeta, contractMeta] = await Promise.all([
      voucher instanceof File ? storePdf(requestId, "VOUCHER", voucher) : null,
      storePdf(requestId, "CONTRACT", contractFile),
    ]);
    if (voucherMeta) stored.push(voucherMeta);
    stored.push(contractMeta);
    const created = await db.dmaRequest.create({
      data: {
        id: requestId,
        requesterId: user.id,
        actionType: parsed.data.actionType,
        contractName: coral.number,
        observations: parsed.data.observations || null,
        coralContractId: coral.id,
        store: resolveContractStore(coral.number, coral.store),
        status: "ANALYZING",
        submittedAt: new Date(),
        documents: {
          create: [
            ...(voucherMeta && voucher instanceof File
              ? [
                  {
                    kind: "VOUCHER",
                    storageKey: voucherMeta.storageKey,
                    originalName: voucher.name,
                    mimeType: voucherMeta.mimeType,
                    sizeBytes: voucherMeta.sizeBytes,
                    sha256: voucherMeta.sha256,
                  },
                ]
              : []),
            {
              kind: "CONTRACT",
              storageKey: contractMeta.storageKey,
              originalName: contractFile.name,
              mimeType: contractMeta.mimeType,
              sizeBytes: contractMeta.sizeBytes,
              sha256: contractMeta.sha256,
            },
          ],
        },
        auditEvents: {
          create: {
            actorId: user.id,
            event: "REQUEST_SUBMITTED",
            details: {
              contract: coral.number,
              coralSimulated: Boolean((coral.raw as { simulated?: boolean } | null)?.simulated),
              removedAttachments: parseDocumentRemovalHistory(form.get("removedAttachments")),
            },
          },
        },
      },
    });
    // A análise (até 2 min) roda depois da resposta: o balanceador da AWS corta conexões longas. A tela acompanha o status até concluir.
    after(() => analyzeRequest(created.id, created.version, voucherMeta?.storageKey ?? null, contractMeta.storageKey));
    return NextResponse.json({ requestId: created.id, status: "ANALYZING" }, { status: 201 });
  } catch (error) {
    await Promise.all(stored.map((item) => removeStoredPdf(item.storageKey)));
    return apiError(error instanceof Error ? error.message : "Não foi possível criar a solicitação.", 400);
  }
}
