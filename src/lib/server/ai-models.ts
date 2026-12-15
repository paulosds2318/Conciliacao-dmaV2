import { db } from "@/lib/db";
import { DEFAULT_AI_MODEL, acceptsFiles, validateModelChoice } from "@/lib/ai-models";
import { AI_TASK } from "@/lib/server/ai-usage";

const clean = (value: string | undefined) =>
  value
    ?.trim()
    .replace(/^["']|["']$/g, "")
    .trim() || null;

/**
 * Modelo da análise de documentos: o que o administrador escolheu na tela; senão `OPENROUTER_MODEL`; senão o padrão do sistema.
 * `source` diz de onde veio, para a tela explicar.
 */
export async function getModelConfig() {
  const row = await db.aiTaskConfig.findUnique({ where: { task: AI_TASK } }).catch(() => null);
  const fromEnv = clean(process.env.OPENROUTER_MODEL);
  return {
    primary: row?.primaryModel ?? fromEnv ?? DEFAULT_AI_MODEL,
    fallback: row?.fallbackModel ?? null,
    source: row ? ("admin" as const) : fromEnv ? ("env" as const) : ("default" as const),
    updatedAt: row?.updatedAt ?? null,
  };
}

/** Atualiza a lista de modelos do OpenRouter (endpoint público de catálogo). */
export async function syncModelCatalog() {
  const response = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(30_000), cache: "no-store" });
  if (!response.ok) throw new Error(`O OpenRouter respondeu ${response.status} ao listar os modelos.`);
  const json = (await response.json()) as {
    data?: Array<{
      id: string;
      name?: string;
      context_length?: number;
      pricing?: { prompt?: string; completion?: string };
      architecture?: { input_modalities?: unknown };
    }>;
  };
  const rows = (json.data ?? []).map((model) => ({
    modelId: model.id,
    name: model.name ?? model.id,
    contextLength: model.context_length ?? null,
    promptPriceUsd: model.pricing?.prompt && Number.isFinite(Number(model.pricing.prompt)) ? model.pricing.prompt : null,
    completionPriceUsd: model.pricing?.completion && Number.isFinite(Number(model.pricing.completion)) ? model.pricing.completion : null,
    acceptsFiles: acceptsFiles(model.architecture?.input_modalities),
    syncedAt: new Date(),
  }));
  if (!rows.length) throw new Error("O OpenRouter não devolveu nenhum modelo.");
  await db.$transaction([db.aiModelCatalog.deleteMany(), db.aiModelCatalog.createMany({ data: rows })]);
  return rows.length;
}

export async function saveModelConfig(actor: { id: string; name: string }, primary: string, fallback: string) {
  const catalog = await db.aiModelCatalog.findMany({ select: { modelId: true, acceptsFiles: true } });
  const choice = validateModelChoice(primary, fallback, catalog);
  if (!choice.ok) return choice;
  const before = await getModelConfig();
  await db.$transaction(async (tx) => {
    await tx.aiTaskConfig.upsert({
      where: { task: AI_TASK },
      create: { task: AI_TASK, primaryModel: choice.primary, fallbackModel: choice.fallback, updatedById: actor.id },
      update: { primaryModel: choice.primary, fallbackModel: choice.fallback, updatedById: actor.id },
    });
    for (const [field, oldValue, newValue] of [
      ["primary_model", before.primary, choice.primary],
      ["fallback_model", before.fallback, choice.fallback],
    ] as const) {
      if (oldValue !== newValue)
        await tx.aiConfigHistory.create({
          data: { task: AI_TASK, field, oldValue, newValue, changedById: actor.id, changedByName: actor.name },
        });
    }
  });
  return { ok: true as const };
}

export async function modelsOverview() {
  const [config, catalog, history, stats] = await Promise.all([
    getModelConfig(),
    db.aiModelCatalog.findMany({ orderBy: { name: "asc" } }),
    db.aiConfigHistory.findMany({ orderBy: { changedAt: "desc" }, take: 10 }),
    db.aiCall.groupBy({
      by: ["model"],
      where: { at: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      _count: { _all: true },
      _avg: { costBrl: true, latencyMs: true },
    }),
  ]);
  return { config, catalog, history, stats };
}
