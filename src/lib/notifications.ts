import { actionLabel } from "@/lib/services/actions";

/** Textos e destinos dos avisos do sininho. Funções puras: o que gravar no banco e para onde o clique leva. */
export type NotificationDraft = { kind: string; title: string; message: string; href: string };

const actionName = actionLabel;
const subject = (contractName: string, actionType: string) => `${contractName} · ${actionName(actionType)}`;
const clip = (text: string, max = 140) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

type RequestRef = { contractName: string; actionType: string };

/** Para os administradores: chegou uma solicitação (ou uma correção) pronta para aprovar ou reprovar. */
export const newRequestNotice = (r: RequestRef, requesterName: string, options: { depositMissing?: boolean } = {}): NotificationDraft => ({
  kind: "REQUEST_RECEIVED",
  title: "Nova solicitação para analisar",
  message: `${subject(r.contractName, r.actionType)} · enviada por ${requesterName}.${options.depositMissing ? " Atenção: não foi encontrada no contrato a caução da proteção do cartão." : ""}`,
  href: "/analise",
});

/** Para quem abriu: a solicitação foi aprovada e a ação já foi aplicada no Coral. */
export const approvedNotice = (r: RequestRef): NotificationDraft => ({
  kind: "REQUEST_APPROVED",
  title: "Solicitação aprovada",
  message: `${subject(r.contractName, r.actionType)} foi aprovada e a ação foi concluída.`,
  href: "/minhas-solicitacoes",
});

/** Para quem abriu: o administrador reprovou, ou a validação dos documentos recusou. */
export const rejectedNotice = (r: RequestRef, reason: string | null, automatic: boolean): NotificationDraft => ({
  kind: "REQUEST_REJECTED",
  title: automatic ? "Solicitação recusada na validação" : "Solicitação reprovada",
  message: `${subject(r.contractName, r.actionType)}${reason ? ` · ${clip(reason)}` : "."}`,
  href: "/minhas-solicitacoes",
});

/** Para quem abriu e para os administradores: a aprovação não chegou a ser aplicada no Coral. */
export const executionProblemNotice = (r: RequestRef, uncertain: boolean, admin: boolean): NotificationDraft => ({
  kind: "EXECUTION_PROBLEM",
  title: uncertain ? "Resultado da ação incerto" : "A ação não foi concluída",
  message: uncertain
    ? `${subject(r.contractName, r.actionType)} · o Coral não confirmou o resultado; confira antes de repetir.`
    : `${subject(r.contractName, r.actionType)} · a aprovação ficou registrada, mas o Coral não aplicou a ação.`,
  href: admin ? "/analise" : "/minhas-solicitacoes",
});

/** Para quem abriu: a análise automática dos documentos falhou e a solicitação espera uma nova tentativa. */
export const analysisFailedNotice = (r: RequestRef): NotificationDraft => ({
  kind: "ANALYSIS_FAILED",
  title: "A análise não foi concluída",
  message: `${subject(r.contractName, r.actionType)} · houve um erro na análise dos documentos; abra a solicitação e tente analisar de novo.`,
  href: "/minhas-solicitacoes",
});

/** Para quem abriu: o administrador conferiu no Coral um resultado que estava incerto. */
export const executionResolvedNotice = (r: RequestRef, applied: boolean): NotificationDraft => ({
  kind: applied ? "REQUEST_APPROVED" : "EXECUTION_PROBLEM",
  title: applied ? "Ação confirmada no Coral" : "A ação não foi aplicada",
  message: applied
    ? `${subject(r.contractName, r.actionType)} · o administrador conferiu e a ação foi concluída.`
    : `${subject(r.contractName, r.actionType)} · o administrador conferiu e a ação não foi aplicada no Coral.`,
  href: "/minhas-solicitacoes",
});

/** Para quem enviou a planilha: o processamento terminou. */
export const batchFinishedNotice = (fileName: string, ok: boolean): NotificationDraft => ({
  kind: "BATCH_FINISHED",
  title: ok ? "Planilha concluída" : "Planilha concluída com pendências",
  message: ok ? `${fileName} foi processada por completo.` : `${fileName} terminou, mas algumas linhas precisam de conferência.`,
  href: "/acoes-manuais",
});

/** Para os administradores: o gasto com IA chegou a 80% ou 100% do limite do mês. */
export const aiBudgetNotice = (threshold: 80 | 100, spentBrl: number, limitBrl: number): NotificationDraft => {
  const money = (value: number) => `R$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return {
    kind: "AI_BUDGET",
    title: threshold === 100 ? "Limite mensal de IA atingido" : "Gasto com IA em 80% do limite",
    message: `${money(spentBrl)} de ${money(limitBrl)} no mês.`,
    href: "/custos-ia",
  };
};
