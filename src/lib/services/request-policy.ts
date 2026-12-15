import { ACCEPTED_DOCUMENT_MIME_TYPES } from "@/lib/document-types";
/** O atendente só edita/cancela solicitações devolvidas pela análise; na fila do administrador fica bloqueado. */
export const ATTENDANT_MANAGEABLE_STATUSES: readonly string[] = ["REJECTED", "ANALYSIS_FAILED"];
/**
 * Solicitações que o administrador pode excluir da tela de devolvidas. Excluir arquiva: o registro, os documentos e o histórico
 * continuam guardados e aparecem no acompanhamento geral como "Arquivada".
 */
export const ARCHIVABLE_STATUSES: readonly string[] = ["REJECTED", "ANALYSIS_FAILED", "CANCELLED"];
export const REQUIRED_DOCUMENT_KINDS = ["VOUCHER", "CONTRACT"] as const;
export type RequiredDocumentKind = (typeof REQUIRED_DOCUMENT_KINDS)[number];
export type UploadedDocument = { kind: string; mimeType: string };
/** Considerar DMA e a proteção do cartão de crédito dispensam o voucher: somente o contrato é anexado. */
export function requiresVoucher(actionType: string) {
  return actionType !== "CONSIDERAR_DMA" && actionType !== "DESCONSIDERAR_DMA_CARTAO";
}
export function requiredDocumentKinds(actionType: string): RequiredDocumentKind[] {
  return requiresVoucher(actionType) ? [...REQUIRED_DOCUMENT_KINDS] : ["CONTRACT"];
}
export function missingRequiredDocuments(documents: UploadedDocument[], actionType = "DESCONSIDERAR_DMA"): RequiredDocumentKind[] {
  return requiredDocumentKinds(actionType).filter(
    (kind) => !documents.some((document) => document.kind === kind && ACCEPTED_DOCUMENT_MIME_TYPES.includes(document.mimeType)),
  );
}
export function canSubmitRequest(contractValidated: boolean, documents: UploadedDocument[], actionType?: string) {
  return contractValidated && missingRequiredDocuments(documents, actionType).length === 0;
}
