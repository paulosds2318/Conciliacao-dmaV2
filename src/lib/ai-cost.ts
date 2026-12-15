/** Regras de custo da IA, sem banco nem rede: leitura do uso, conversão para real, limite do mês e períodos da tela de custos. */

export type Usage = {
  promptTokens: number | null;
  completionTokens: number | null;
  cachedTokens: number | null;
  reasoningTokens: number | null;
  costUsd: number | null;
};

/** Lê o bloco `usage` da resposta do OpenRouter; o que não veio fica nulo (nunca zero inventado). */
export function parseUsage(raw: unknown): Usage {
  const usage = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  const details = (key: string) => (usage[key] && typeof usage[key] === "object" ? (usage[key] as Record<string, unknown>) : {});
  return {
    promptTokens: number(usage.prompt_tokens),
    completionTokens: number(usage.completion_tokens),
    cachedTokens: number(details("prompt_tokens_details").cached_tokens),
    reasoningTokens: number(details("completion_tokens_details").reasoning_tokens),
    costUsd: number(usage.cost),
  };
}

/** Dólar em real na cotação dada; sem custo ou sem cotação, não há valor (nulo). */
export function toBrl(costUsd: number | null, fx: number | null) {
  return costUsd === null || fx === null || !(fx > 0) ? null : costUsd * fx;
}

export const monthKey = (isoDate: string) => isoDate.slice(0, 7);

/** Uso do limite do mês. Sem limite definido não há percentual. */
export function budgetState(spentBrl: number, limitBrl: number | null) {
  return { spent: spentBrl, limit: limitBrl, pct: limitBrl && limitBrl > 0 ? (spentBrl / limitBrl) * 100 : null };
}

/** Qual alerta enviar agora: 100% tem prioridade; cada limiar só é avisado uma vez por mês. */
export function alertToSend(pct: number | null, sent: { alert80: boolean; alert100: boolean }): 80 | 100 | null {
  if (pct === null) return null;
  if (pct >= 100 && !sent.alert100) return 100;
  if (pct >= 80 && !sent.alert80 && !sent.alert100) return 80;
  return null;
}

/** Projeção do mês no ritmo atual: o gasto até hoje, dividido pelos dias passados, vezes os dias do mês. */
export function projection(monthSpentBrl: number, dayOfMonth: number, daysInMonth: number) {
  return (monthSpentBrl / Math.max(1, dayOfMonth)) * daysInMonth;
}

// ---------- períodos da tela de custos (datas AAAA-MM-DD, horário de São Paulo) ----------
export type CostPeriod = { mode: "hoje" | "7d" | "mes" | "mesant" | "custom"; from: string; to: string; label: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (value: string) =>
  ISO.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function parsePeriod(input: { periodo?: string; de?: string; ate?: string }, today: string): CostPeriod {
  const monthStart = `${today.slice(0, 7)}-01`;
  if (input.periodo === "hoje") return { mode: "hoje", from: today, to: today, label: `Hoje (${br(today)})` };
  if (input.periodo === "7d")
    return { mode: "7d", from: shift(today, -6), to: today, label: `Últimos 7 dias (${br(shift(today, -6))} a ${br(today)})` };
  if (input.periodo === "mesant") {
    const to = shift(monthStart, -1);
    const from = `${to.slice(0, 7)}-01`;
    return { mode: "mesant", from, to, label: `Mês anterior (${br(from)} a ${br(to)})` };
  }
  if (input.periodo === "custom" && input.de && input.ate && isRealDate(input.de) && isRealDate(input.ate)) {
    const [from, to] = input.de <= input.ate ? [input.de, input.ate] : [input.ate, input.de];
    return { mode: "custom", from, to, label: `${br(from)} a ${br(to)}` };
  }
  return { mode: "mes", from: monthStart, to: today, label: `Mês atual (${br(monthStart)} a ${br(today)})` };
}
