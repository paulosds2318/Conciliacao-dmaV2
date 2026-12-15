/** Escolha do modelo de IA: padrão do sistema, validação do que o administrador digita e leitura do catálogo do OpenRouter. */

/** Modelo padrão da conferência de voucher e contrato quando ninguém escolheu outro (e `OPENROUTER_MODEL` não está definida). */
export const DEFAULT_AI_MODEL = "deepseek/deepseek-v4.1-flash-1017";

export type CatalogEntry = { modelId: string; acceptsFiles: boolean };

/** Dólar por token (como o OpenRouter informa) para dólar por 1 milhão de tokens, que é como a tela mostra. */
export const perMillion = (pricePerToken: number | string | null | undefined) =>
  pricePerToken === null || pricePerToken === undefined || pricePerToken === "" || !Number.isFinite(Number(pricePerToken))
    ? null
    : Number(pricePerToken) * 1_000_000;

/** O modelo precisa ler arquivo: a análise manda PDF ou imagem do voucher e do contrato. */
export const acceptsFiles = (inputModalities: unknown) =>
  Array.isArray(inputModalities) && inputModalities.some((item) => item === "file" || item === "image");

export function validateModelChoice(
  primary: string,
  fallback: string,
  catalog: CatalogEntry[],
): { ok: true; primary: string; fallback: string | null } | { ok: false; error: string } {
  const main = primary.trim();
  const reserve = fallback.trim();
  if (!main) return { ok: false, error: "Escolha o modelo principal." };
  if (reserve && reserve === main) return { ok: false, error: "O modelo reserva deve ser diferente do principal." };
  if (catalog.length) {
    for (const [label, id] of [
      ["principal", main],
      ["reserva", reserve],
    ] as const) {
      if (!id) continue;
      const entry = catalog.find((item) => item.modelId === id);
      if (!entry)
        return { ok: false, error: `O modelo ${label} não está na lista do OpenRouter. Use “Sincronizar modelos” ou confira o nome.` };
      if (!entry.acceptsFiles) return { ok: false, error: `O modelo ${label} não lê PDF nem imagem, e a análise precisa disso.` };
    }
  }
  return { ok: true, primary: main, fallback: reserve || null };
}
