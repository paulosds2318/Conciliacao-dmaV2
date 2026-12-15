import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { alertToSend, budgetState, daysBetween, monthKey, projection, toBrl, type CostPeriod, type Usage } from "@/lib/ai-cost";
import { aiBudgetNotice } from "@/lib/notifications";
import { notifyAdmins } from "@/lib/server/notifications";

export const AI_TASK = "document_comparison";
const TZ = "America/Sao_Paulo";
const LOCAL_DAY = Prisma.sql`("at" AT TIME ZONE 'America/Sao_Paulo')::date`;

export const todayInSaoPaulo = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

// ---------- câmbio ----------
/** PTAX de venda mais recente do Banco Central (últimos 10 dias, para cobrir fim de semana e feriado). */
async function fetchPtax(today: string): Promise<number | null> {
  const us = (iso: string) => `${iso.slice(5, 7)}-${iso.slice(8, 10)}-${iso.slice(0, 4)}`;
  const start = new Date(Date.parse(`${today}T00:00:00Z`) - 10 * 86_400_000).toISOString().slice(0, 10);
  const url =
    "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)" +
    `?@dataInicial='${us(start)}'&@dataFinalCotacao='${us(today)}'&$orderby=dataHoraCotacao%20desc&$top=1&$format=json&$select=cotacaoVenda`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (!response.ok) return null;
    const rate = ((await response.json()) as { value?: Array<{ cotacaoVenda?: number }> }).value?.[0]?.cotacaoVenda;
    return typeof rate === "number" && rate > 0 ? rate : null;
  } catch {
    return null;
  }
}

/** Cotação em uso: a fixada por um administrador (se houver) ou a PTAX; busca a PTAX uma vez por dia, sob demanda. */
export async function currentFx() {
  const today = todayInSaoPaulo();
  const [ptax, manual] = await Promise.all([
    db.fxRate.findFirst({ where: { source: "ptax" }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.fxRate.findFirst({ where: { source: "manual" }, orderBy: { createdAt: "desc" } }),
  ]);
  let latestPtax = ptax;
  if (!ptax || ptax.date < today) {
    const rate = await fetchPtax(today);
    if (rate) latestPtax = await db.fxRate.create({ data: { date: today, source: "ptax", rate } });
  }
  const manualRate = manual ? Number(manual.rate) : 0;
  return {
    ptax: latestPtax,
    manual: manual && manualRate > 0 ? manual : null,
    rate: manualRate > 0 ? manualRate : latestPtax ? Number(latestPtax.rate) : null,
  };
}

// ---------- limite do mês ----------
export async function monthSpentBrl(month = monthKey(todayInSaoPaulo())) {
  const rows = await db.$queryRaw<Array<{ total: number }>>(Prisma.sql`
    SELECT COALESCE(SUM("costBrl"), 0)::float8 AS total FROM ai_calls
    WHERE to_char(${LOCAL_DAY}, 'YYYY-MM') = ${month}`);
  return rows[0]?.total ?? 0;
}

export async function budgetStatus() {
  const month = monthKey(todayInSaoPaulo());
  const [row, spent] = await Promise.all([db.aiBudget.findUnique({ where: { month } }), monthSpentBrl(month)]);
  return {
    month,
    ...budgetState(spent, row ? Number(row.limitBrl) : null),
    alert80: !!row?.alert80SentAt,
    alert100: !!row?.alert100SentAt,
  };
}

/** Com `AI_SUSPEND_AT_LIMIT=true`, a análise de documentos para ao atingir o limite (por padrão só avisa). */
export async function aiSuspendedByBudget() {
  if (process.env.AI_SUSPEND_AT_LIMIT !== "true") return false;
  const status = await budgetStatus();
  return status.pct !== null && status.pct >= 100;
}

/** Avisa os administradores (sininho) uma vez por limiar, 80% e 100%, em cada mês. */
async function checkBudgetAlerts() {
  const status = await budgetStatus();
  const which = alertToSend(status.pct, { alert80: status.alert80, alert100: status.alert100 });
  if (!which || status.limit === null || status.pct === null) return;
  const now = new Date();
  await db.aiBudget.update({
    where: { month: status.month },
    data: which === 100 ? { alert100SentAt: now, ...(status.alert80 ? {} : { alert80SentAt: now }) } : { alert80SentAt: now },
  });
  await notifyAdmins(aiBudgetNotice(which, status.spent, status.limit));
}

export async function setBudget(limitBrl: number) {
  if (!Number.isFinite(limitBrl) || limitBrl <= 0) return { ok: false as const, error: "Informe um limite maior que zero." };
  const month = monthKey(todayInSaoPaulo());
  await db.aiBudget.upsert({
    where: { month },
    create: { month, limitBrl },
    update: { limitBrl, alert80SentAt: null, alert100SentAt: null },
  });
  return { ok: true as const };
}

/** Cotação fixada por um administrador; 0 remove a fixa e volta a valer a PTAX. */
export async function setManualFx(rate: number, userId: string) {
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) return { ok: false as const, error: "Cotação inválida." };
  await db.fxRate.create({ data: { date: todayInSaoPaulo(), source: "manual", rate, setById: userId } });
  return { ok: true as const };
}

// ---------- registro das chamadas ----------
export type CallRecord = {
  model: string;
  provider?: string | null;
  requestId?: string | null;
  generationId?: string | null;
  usage?: Usage;
  latencyMs: number;
  status: "ok" | "error";
  error?: string;
};

/**
 * Grava uma chamada à IA com o custo em real na cotação do dia. Nunca atrapalha a análise: se a gravação falhar, só vai para o log.
 */
export async function recordAiCall(call: CallRecord) {
  try {
    const usage = call.usage;
    const fx = usage?.costUsd != null ? (await currentFx()).rate : null;
    await db.aiCall.create({
      data: {
        task: AI_TASK,
        model: call.model,
        provider: call.provider ?? null,
        requestId: call.requestId ?? null,
        generationId: call.generationId ?? null,
        promptTokens: usage?.promptTokens ?? null,
        completionTokens: usage?.completionTokens ?? null,
        cachedTokens: usage?.cachedTokens ?? null,
        reasoningTokens: usage?.reasoningTokens ?? null,
        costUsd: usage?.costUsd ?? null,
        fxRate: fx,
        costBrl: toBrl(usage?.costUsd ?? null, fx),
        latencyMs: call.latencyMs,
        status: call.status,
        error: call.error?.slice(0, 500) ?? null,
      },
    });
    await checkBudgetAlerts();
  } catch (error) {
    console.error("[ia] não foi possível registrar a chamada", error instanceof Error ? error.message : error);
  }
}

// ---------- tela de custos ----------
type Row = Record<string, string | number | null>;

export async function costOverview(period: CostPeriod) {
  const today = todayInSaoPaulo();
  const inRange = Prisma.sql`${LOCAL_DAY} BETWEEN ${period.from}::date AND ${period.to}::date`;
  const [totals] = await db.$queryRaw<
    Array<{
      period_brl: number;
      period_usd: number;
      period_n: number;
      period_tokens: number;
      period_errors: number;
      today_brl: number;
      today_n: number;
      month_brl: number;
    }>
  >(Prisma.sql`
    SELECT
      COALESCE(SUM("costBrl") FILTER (WHERE ${inRange}), 0)::float8 AS period_brl,
      COALESCE(SUM("costUsd") FILTER (WHERE ${inRange}), 0)::float8 AS period_usd,
      (COUNT(*) FILTER (WHERE ${inRange}))::int AS period_n,
      COALESCE(SUM(COALESCE("promptTokens",0) + COALESCE("completionTokens",0)) FILTER (WHERE ${inRange}), 0)::float8 AS period_tokens,
      (COUNT(*) FILTER (WHERE ${inRange} AND status = 'error'))::int AS period_errors,
      COALESCE(SUM("costBrl") FILTER (WHERE ${LOCAL_DAY} = ${today}::date), 0)::float8 AS today_brl,
      (COUNT(*) FILTER (WHERE ${LOCAL_DAY} = ${today}::date))::int AS today_n,
      COALESCE(SUM("costBrl") FILTER (WHERE ${LOCAL_DAY} >= date_trunc('month', ${today}::date)), 0)::float8 AS month_brl
    FROM ai_calls`);
  const day = Number(today.slice(8, 10));
  const daysInMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();

  const monthly = daysBetween(period.from, period.to) > 62;
  const perDay = await db.$queryRaw<Array<{ k: string; label: string; brl: number; usd: number }>>(
    monthly
      ? Prisma.sql`SELECT to_char(date_trunc('month', ${LOCAL_DAY}), 'YYYY-MM') AS k, to_char(date_trunc('month', ${LOCAL_DAY}), 'MM/YY') AS label,
          COALESCE(SUM("costBrl"),0)::float8 AS brl, COALESCE(SUM("costUsd"),0)::float8 AS usd FROM ai_calls WHERE ${inRange}
          GROUP BY date_trunc('month', ${LOCAL_DAY}) ORDER BY date_trunc('month', ${LOCAL_DAY})`
      : Prisma.sql`SELECT to_char(${LOCAL_DAY}, 'YYYY-MM-DD') AS k, to_char(${LOCAL_DAY}, 'DD') AS label,
          COALESCE(SUM("costBrl"),0)::float8 AS brl, COALESCE(SUM("costUsd"),0)::float8 AS usd FROM ai_calls WHERE ${inRange}
          GROUP BY ${LOCAL_DAY} ORDER BY ${LOCAL_DAY}`,
  );

  const byModel = await db.$queryRaw<Row[]>(Prisma.sql`
    SELECT model, COUNT(*)::int AS calls,
      COALESCE(SUM("promptTokens"),0)::float8 AS tin, COALESCE(SUM("completionTokens"),0)::float8 AS tout,
      COALESCE(SUM("costBrl"),0)::float8 AS brl, COALESCE(SUM("costUsd"),0)::float8 AS usd,
      AVG("latencyMs")::float8 AS latency, AVG(CASE WHEN status = 'error' THEN 1.0 ELSE 0.0 END)::float8 AS err
    FROM ai_calls WHERE ${inRange} GROUP BY model ORDER BY brl DESC`);

  const recent = await db.aiCall.findMany({
    where: { at: { gte: new Date(Date.now() - 31 * 86_400_000) } },
    orderBy: { at: "desc" },
    take: 15,
    select: {
      id: true,
      at: true,
      model: true,
      status: true,
      error: true,
      latencyMs: true,
      promptTokens: true,
      completionTokens: true,
      costBrl: true,
      costUsd: true,
      requestId: true,
    },
  });
  const requestIds = [...new Set(recent.flatMap((call) => (call.requestId ? [call.requestId] : [])))];
  const requests = requestIds.length
    ? await db.dmaRequest.findMany({ where: { id: { in: requestIds } }, select: { id: true, contractName: true } })
    : [];

  const fx = await currentFx();
  return {
    totals,
    projectionBrl: projection(totals.month_brl, day, daysInMonth),
    perDay,
    monthly,
    byModel,
    recent: recent.map((call) => ({ ...call, contractName: requests.find((r) => r.id === call.requestId)?.contractName ?? null })),
    fx,
    budget: await budgetStatus(),
  };
}

/** Saldo de créditos no OpenRouter: precisa de chave de gerenciamento; com chave comum devolve nulo. */
export async function fetchCredits(): Promise<{ total: number; usage: number } | null> {
  const key = (process.env.OPENROUTER_MANAGEMENT_KEY ?? process.env.OPENROUTER_API_KEY)?.trim().replace(/^["']|["']$/g, "");
  if (!key) return null;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/credits", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = ((await response.json()) as { data?: { total_credits: number; total_usage: number } }).data;
    return data ? { total: data.total_credits, usage: data.total_usage } : null;
  } catch {
    return null;
  }
}
